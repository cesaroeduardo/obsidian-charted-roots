import { describe, expect, it } from 'vitest';
import {
	buildPersonProfile,
	parseInstagram,
	parseSources,
	parseTasks,
	parseTimeline,
	sideLabel,
} from '../src/ui/views/heritage-tree/person-profile-data';
import type { PersonNode } from '../src/core/family-graph';

function person(partial: Partial<PersonNode> & { crId: string; name: string }): PersonNode {
	return {
		file: { path: partial.name + '.md' },
		stepfatherCrIds: [],
		stepmotherCrIds: [],
		adoptiveParentCrIds: [],
		adoptedChildCrIds: [],
		stepchildrenCrIds: [],
		parentCrIds: [],
		spouseCrIds: [],
		childrenCrIds: [],
		...partial,
	} as PersonNode;
}

const ernestoMd = `---
name: Ernesto de Cordova
apelido:
  - Nene
---

## Biografia

Instagram: [ernestocordova](https://www.instagram.com/ernestocordova/)

## Linha do tempo

### Nascimento
- **Data:** 21/11/1994
- **Local:** 
- **Descrição:** 

### Batismo
- **Data:** 
- **Local:** 
- **Descrição:** 

### Casamento
- **Data:** 
- **Local:** 
- **Descrição:** 

## Fontes
- Informado por Ernesto de Cordova (01/01/2027)
- *Arraste certidões*

## Pendências
- [x] Registrar os nomes dos três irmãos.
- [ ] Completar: local de nascimento.
`;

describe('person profile data', () => {
	it('builds Ernesto with relatives, nickname, instagram and dated timeline only', () => {
		const ricardo = person({ crId: 'ricardo', name: 'Ricardo Elias Almeida', childrenCrIds: ['ernesto', 'gilberto', 'irene', 'rodrigo'] });
		const celina = person({ crId: 'celina', name: 'Celina de Cordova', childrenCrIds: ['ernesto', 'gilberto', 'irene', 'rodrigo'], fatherCrId: 'leonardo', motherCrId: 'corina' });
		const leonardo = person({ crId: 'leonardo', name: 'Leonardo Cristiano de Cordova', childrenCrIds: ['celina'] });
		const corina = person({ crId: 'corina', name: 'Corina de Barreto', childrenCrIds: ['celina'] });
		const ernesto = person({
			crId: 'ernesto',
			name: 'Ernesto de Cordova',
			birthDate: '1994-11-21',
			fatherCrId: 'ricardo',
			motherCrId: 'celina',
		});
		const gilberto = person({ crId: 'gilberto', name: 'Gilberto de Cordova', fatherCrId: 'ricardo', motherCrId: 'celina' });
		const irene = person({ crId: 'irene', name: 'Irene de Cordova', fatherCrId: 'ricardo', motherCrId: 'celina' });
		const rodrigo = person({ crId: 'rodrigo', name: 'Rodrigo de Cordova', fatherCrId: 'ricardo', motherCrId: 'celina' });
		const people = [ricardo, celina, leonardo, corina, ernesto, gilberto, irene, rodrigo];
		const graph = {
			ensureCacheLoaded() {},
			getPersonByCrId: (id: string) => people.find(p => p.crId === id),
			getAllPeople: () => people,
		};
		const profile = buildPersonProfile({
			graph,
			crId: 'ernesto',
			frontmatter: {
				name: 'Ernesto de Cordova',
				apelido: ['Nene', 'Ernesto de Cordova Almeida'],
				local_nascimento: '',
				profissao: '',
				lado: ['paterno', 'materno'],
				status: 'vivo',
			},
			markdown: ernestoMd,
			today: new Date(2027, 0, 1, 12),
		});
		expect(profile).not.toBeNull();
		expect(profile!.nicknames).toEqual(['Nene', 'Ernesto de Cordova Almeida']);
		expect(profile!.lifeLabel).toBe('21/11/1994 · 32 anos');
		expect(profile!.birthPlace).toBe('');
		expect(profile!.occupation).toBe('');
		expect(profile!.sideLabel).toBe('Lado paterno e materno');
		expect(profile!.instagram).toEqual({ handle: 'ernestocordova', url: 'https://www.instagram.com/ernestocordova/' });
		expect(profile!.parents.map(p => p.name)).toEqual(['Ricardo Elias Almeida', 'Celina de Cordova']);
		expect(profile!.siblings.map(p => p.name)).toEqual(['Gilberto de Cordova', 'Irene de Cordova', 'Rodrigo de Cordova']);
		expect(profile!.children).toEqual([]);
		expect(profile!.counters.map(c => c.label)).toEqual(['Filhos', 'Irmãos']);
		expect(profile!.counters.map(c => c.value)).toEqual([0, 3]);
		expect(profile!.timeline.map(e => e.title)).toEqual(['Nascimento']);
		expect(profile!.timeline[0].date).toBe('21/11/1994');
		expect(profile!.sources).toEqual(['Informado por Ernesto de Cordova (01/01/2027)']);
		expect(profile!.tasks.map(t => t.done)).toEqual([true, false]);
	});

	it('counts grandchildren and keeps Celina profession and spouse', () => {
		const leonardo = person({ crId: 'leonardo', name: 'Leonardo Cristiano de Cordova', childrenCrIds: ['celina', 'renata', 'fabio'] });
		const corina = person({ crId: 'corina', name: 'Corina de Barreto', childrenCrIds: ['celina', 'renata', 'fabio'] });
		const celina = person({
			crId: 'celina',
			name: 'Celina de Cordova',
			birthDate: '1979',
			occupation: 'Bibliotecária',
			fatherCrId: 'leonardo',
			motherCrId: 'corina',
			spouseCrIds: ['ricardo'],
			childrenCrIds: ['ernesto', 'gilberto'],
		});
		const ricardo = person({ crId: 'ricardo', name: 'Ricardo Elias Almeida', spouseCrIds: ['celina'] });
		const ernesto = person({ crId: 'ernesto', name: 'Ernesto de Cordova', fatherCrId: 'ricardo', motherCrId: 'celina' });
		const gilberto = person({ crId: 'gilberto', name: 'Gilberto de Cordova', fatherCrId: 'ricardo', motherCrId: 'celina', childrenCrIds: ['neto'] });
		const neto = person({ crId: 'neto', name: 'Neto' });
		const renata = person({ crId: 'renata', name: 'Renata de Cordova', fatherCrId: 'leonardo', motherCrId: 'corina' });
		const fabio = person({ crId: 'fabio', name: 'Fabio de Cordova', fatherCrId: 'leonardo', motherCrId: 'corina' });
		const people = [leonardo, corina, celina, ricardo, ernesto, gilberto, neto, renata, fabio];
		const graph = {
			ensureCacheLoaded() {},
			getPersonByCrId: (id: string) => people.find(p => p.crId === id),
			getAllPeople: () => people,
		};
		const profile = buildPersonProfile({
			graph,
			crId: 'celina',
			frontmatter: { profissao: 'Bibliotecária', lado: 'materno', local_nascimento: '' },
			markdown: 'Instagram: [celinacordova_demo](https://www.instagram.com/celinacordova_demo/)',
			today: new Date(2027, 0, 1, 12),
		});
		expect(profile!.occupation).toBe('Bibliotecária');
		expect(profile!.sideLabel).toBe('Lado materno');
		expect(profile!.lifeLabel).toBe('1979 · ~48 anos');
		expect(profile!.spouses.map(p => p.name)).toEqual(['Ricardo Elias Almeida']);
		expect(profile!.siblings.map(p => p.name)).toEqual(['Renata de Cordova', 'Fabio de Cordova']);
		expect(profile!.children.map(p => p.name)).toEqual(['Ernesto de Cordova', 'Gilberto de Cordova']);
		expect(profile!.counters).toEqual([
			{ value: 2, label: 'Filhos' },
			{ value: 2, label: 'Irmãos' },
			{ value: 1, label: 'Neto' },
		]);
		expect(profile!.instagram?.handle).toBe('celinacordova_demo');
	});

	it('parses note sections without placeholders or empty events', () => {
		expect(parseTimeline(ernestoMd)).toEqual([
			{ title: 'Nascimento', date: '21/11/1994', place: '', description: '' },
		]);
		expect(parseSources(ernestoMd)).toEqual(['Informado por Ernesto de Cordova (01/01/2027)']);
		expect(parseTasks(ernestoMd).filter(t => !t.done)).toHaveLength(1);
		expect(parseInstagram('sem link')).toBeNull();
		expect(sideLabel('')).toBe('');
	});

	it('builds a mini pedigree with grandparents, parents and children', () => {
		const mg = person({ crId: 'mg', name: 'Marcelo de Cordova' });
		const eg = person({ crId: 'eg', name: 'Ester Salgado' });
		const ag = person({ crId: 'ag', name: 'Alberto de Barreto Filho' });
		const vg = person({ crId: 'vg', name: 'Valeria Rinaldi' });
		const leonardo = person({ crId: 'leonardo', name: 'Leonardo Cristiano de Cordova', fatherCrId: 'mg', motherCrId: 'eg', childrenCrIds: ['celina'] });
		const corina = person({ crId: 'corina', name: 'Corina de Barreto', fatherCrId: 'ag', motherCrId: 'vg', childrenCrIds: ['celina'] });
		const celina = person({
			crId: 'celina',
			name: 'Celina de Cordova',
			fatherCrId: 'leonardo',
			motherCrId: 'corina',
			childrenCrIds: ['ernesto', 'gilberto'],
		});
		const ernesto = person({ crId: 'ernesto', name: 'Ernesto de Cordova', fatherCrId: 'ricardo', motherCrId: 'celina' });
		const gilberto = person({ crId: 'gilberto', name: 'Gilberto de Cordova', motherCrId: 'celina' });
		const people = [mg, eg, ag, vg, leonardo, corina, celina, ernesto, gilberto];
		const graph = {
			ensureCacheLoaded() {},
			getPersonByCrId: (id: string) => people.find(item => item.crId === id),
			getAllPeople: () => people,
		};
		const profile = buildPersonProfile({ graph, crId: 'celina' });
		expect(profile!.miniTree.paternalGrandparents.map(item => item.name)).toEqual(['Marcelo de Cordova', 'Ester Salgado']);
		expect(profile!.miniTree.maternalGrandparents.map(item => item.name)).toEqual(['Alberto de Barreto Filho', 'Valeria Rinaldi']);
		expect(profile!.miniTree.father?.name).toBe('Leonardo Cristiano de Cordova');
		expect(profile!.miniTree.mother?.name).toBe('Corina de Barreto');
		expect(profile!.miniTree.person.name).toBe('Celina de Cordova');
		expect(profile!.miniTree.children.map(item => item.name)).toEqual(['Ernesto de Cordova', 'Gilberto de Cordova']);
	});
});
