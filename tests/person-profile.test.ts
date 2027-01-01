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

const eduardoMd = `---
name: Eduardo de Cesaro
apelido:
  - Duda
---

## Biografia

Instagram: [cesaroeduardo](https://www.instagram.com/cesaroeduardo/)

## Linha do tempo

### Nascimento
- **Data:** 22/11/1995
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
- Informado por Eduardo de Cesaro (01/01/2027)
- *Arraste certidões*

## Pendências
- [x] Registrar os nomes dos três irmãos.
- [ ] Completar: local de nascimento.
`;

describe('person profile data', () => {
	it('builds Eduardo with relatives, nickname, instagram and dated timeline only', () => {
		const rudimar = person({ crId: 'rudimar', name: 'Rudimar Ebone Amarante', childrenCrIds: ['eduardo', 'gabriel', 'isabela', 'rafael'] });
		const carla = person({ crId: 'carla', name: 'Carla de Cesaro', childrenCrIds: ['eduardo', 'gabriel', 'isabela', 'rafael'], fatherCrId: 'luiz', motherCrId: 'clarinda' });
		const luiz = person({ crId: 'luiz', name: 'Luiz Carlos de Cesaro', childrenCrIds: ['carla'] });
		const clarinda = person({ crId: 'clarinda', name: 'Clarinda de Bovi', childrenCrIds: ['carla'] });
		const eduardo = person({
			crId: 'eduardo',
			name: 'Eduardo de Cesaro',
			birthDate: '1995-11-22',
			fatherCrId: 'rudimar',
			motherCrId: 'carla',
		});
		const gabriel = person({ crId: 'gabriel', name: 'Gabriel de Cesaro', fatherCrId: 'rudimar', motherCrId: 'carla' });
		const isabela = person({ crId: 'isabela', name: 'Isabela de Cesaro', fatherCrId: 'rudimar', motherCrId: 'carla' });
		const rafael = person({ crId: 'rafael', name: 'Rafael de Cesaro', fatherCrId: 'rudimar', motherCrId: 'carla' });
		const people = [rudimar, carla, luiz, clarinda, eduardo, gabriel, isabela, rafael];
		const graph = {
			ensureCacheLoaded() {},
			getPersonByCrId: (id: string) => people.find(p => p.crId === id),
			getAllPeople: () => people,
		};
		const profile = buildPersonProfile({
			graph,
			crId: 'eduardo',
			frontmatter: {
				name: 'Eduardo de Cesaro',
				apelido: ['Duda', 'Eduardo de Cesaro Amarante'],
				local_nascimento: '',
				profissao: '',
				lado: ['paterno', 'materno'],
				status: 'vivo',
			},
			markdown: eduardoMd,
			today: new Date(2027, 0, 1, 12),
		});
		expect(profile).not.toBeNull();
		expect(profile!.nicknames).toEqual(['Duda', 'Eduardo de Cesaro Amarante']);
		expect(profile!.lifeLabel).toBe('22/11/1995 · 31 anos');
		expect(profile!.birthPlace).toBe('');
		expect(profile!.occupation).toBe('');
		expect(profile!.sideLabel).toBe('Lado paterno e materno');
		expect(profile!.instagram).toEqual({ handle: 'cesaroeduardo', url: 'https://www.instagram.com/cesaroeduardo/' });
		expect(profile!.parents.map(p => p.name)).toEqual(['Rudimar Ebone Amarante', 'Carla de Cesaro']);
		expect(profile!.siblings.map(p => p.name)).toEqual(['Gabriel de Cesaro', 'Isabela de Cesaro', 'Rafael de Cesaro']);
		expect(profile!.children).toEqual([]);
		expect(profile!.counters.map(c => c.label)).toEqual(['Filhos', 'Irmãos', 'Gerações acima']);
		expect(profile!.counters.map(c => c.value)).toEqual([0, 3, 2]);
		expect(profile!.timeline.map(e => e.title)).toEqual(['Nascimento']);
		expect(profile!.timeline[0].date).toBe('22/11/1995');
		expect(profile!.sources).toEqual(['Informado por Eduardo de Cesaro (01/01/2027)']);
		expect(profile!.tasks.map(t => t.done)).toEqual([true, false]);
	});

	it('counts grandchildren and keeps Carla profession and spouse', () => {
		const luiz = person({ crId: 'luiz', name: 'Luiz Carlos de Cesaro', childrenCrIds: ['carla', 'roberta', 'fernando'] });
		const clarinda = person({ crId: 'clarinda', name: 'Clarinda de Bovi', childrenCrIds: ['carla', 'roberta', 'fernando'] });
		const carla = person({
			crId: 'carla',
			name: 'Carla de Cesaro',
			birthDate: '1979',
			occupation: 'Massoterapeuta',
			fatherCrId: 'luiz',
			motherCrId: 'clarinda',
			spouseCrIds: ['rudimar'],
			childrenCrIds: ['eduardo', 'gabriel'],
		});
		const rudimar = person({ crId: 'rudimar', name: 'Rudimar Ebone Amarante', spouseCrIds: ['carla'] });
		const eduardo = person({ crId: 'eduardo', name: 'Eduardo de Cesaro', fatherCrId: 'rudimar', motherCrId: 'carla' });
		const gabriel = person({ crId: 'gabriel', name: 'Gabriel de Cesaro', fatherCrId: 'rudimar', motherCrId: 'carla', childrenCrIds: ['neto'] });
		const neto = person({ crId: 'neto', name: 'Neto' });
		const roberta = person({ crId: 'roberta', name: 'Roberta de Cesaro', fatherCrId: 'luiz', motherCrId: 'clarinda' });
		const fernando = person({ crId: 'fernando', name: 'Fernando de Cesaro', fatherCrId: 'luiz', motherCrId: 'clarinda' });
		const people = [luiz, clarinda, carla, rudimar, eduardo, gabriel, neto, roberta, fernando];
		const graph = {
			ensureCacheLoaded() {},
			getPersonByCrId: (id: string) => people.find(p => p.crId === id),
			getAllPeople: () => people,
		};
		const profile = buildPersonProfile({
			graph,
			crId: 'carla',
			frontmatter: { profissao: 'Massoterapeuta', lado: 'materno', local_nascimento: '' },
			markdown: 'Instagram: [carladcesaro_massoterapia](https://www.instagram.com/carladcesaro_massoterapia/)',
			today: new Date(2027, 0, 1, 12),
		});
		expect(profile!.occupation).toBe('Massoterapeuta');
		expect(profile!.sideLabel).toBe('Lado materno');
		expect(profile!.lifeLabel).toBe('1979 · ~48 anos');
		expect(profile!.spouses.map(p => p.name)).toEqual(['Rudimar Ebone Amarante']);
		expect(profile!.siblings.map(p => p.name)).toEqual(['Roberta de Cesaro', 'Fernando de Cesaro']);
		expect(profile!.children.map(p => p.name)).toEqual(['Eduardo de Cesaro', 'Gabriel de Cesaro']);
		expect(profile!.counters).toEqual([
			{ value: 2, label: 'Filhos' },
			{ value: 2, label: 'Irmãos' },
			{ value: 1, label: 'Neto' },
		]);
		expect(profile!.instagram?.handle).toBe('carladcesaro_massoterapia');
	});

	it('parses note sections without placeholders or empty events', () => {
		expect(parseTimeline(eduardoMd)).toEqual([
			{ title: 'Nascimento', date: '22/11/1995', place: '', description: '' },
		]);
		expect(parseSources(eduardoMd)).toEqual(['Informado por Eduardo de Cesaro (01/01/2027)']);
		expect(parseTasks(eduardoMd).filter(t => !t.done)).toHaveLength(1);
		expect(parseInstagram('sem link')).toBeNull();
		expect(sideLabel('')).toBe('');
	});

	it('builds a mini pedigree with grandparents, parents and children', () => {
		const mg = person({ crId: 'mg', name: 'Modesto de Cesaro' });
		const eg = person({ crId: 'eg', name: 'Elisa Silvestrin' });
		const ag = person({ crId: 'ag', name: 'Antonio de Bovi Filho' });
		const vg = person({ crId: 'vg', name: 'Virginia Rodegheri' });
		const luiz = person({ crId: 'luiz', name: 'Luiz Carlos de Cesaro', fatherCrId: 'mg', motherCrId: 'eg', childrenCrIds: ['carla'] });
		const clarinda = person({ crId: 'clarinda', name: 'Clarinda de Bovi', fatherCrId: 'ag', motherCrId: 'vg', childrenCrIds: ['carla'] });
		const carla = person({
			crId: 'carla',
			name: 'Carla de Cesaro',
			fatherCrId: 'luiz',
			motherCrId: 'clarinda',
			childrenCrIds: ['eduardo', 'gabriel'],
		});
		const eduardo = person({ crId: 'eduardo', name: 'Eduardo de Cesaro', fatherCrId: 'rudimar', motherCrId: 'carla' });
		const gabriel = person({ crId: 'gabriel', name: 'Gabriel de Cesaro', motherCrId: 'carla' });
		const people = [mg, eg, ag, vg, luiz, clarinda, carla, eduardo, gabriel];
		const graph = {
			ensureCacheLoaded() {},
			getPersonByCrId: (id: string) => people.find(item => item.crId === id),
			getAllPeople: () => people,
		};
		const profile = buildPersonProfile({ graph, crId: 'carla' });
		expect(profile!.miniTree.paternalGrandparents.map(item => item.name)).toEqual(['Modesto de Cesaro', 'Elisa Silvestrin']);
		expect(profile!.miniTree.maternalGrandparents.map(item => item.name)).toEqual(['Antonio de Bovi Filho', 'Virginia Rodegheri']);
		expect(profile!.miniTree.father?.name).toBe('Luiz Carlos de Cesaro');
		expect(profile!.miniTree.mother?.name).toBe('Clarinda de Bovi');
		expect(profile!.miniTree.person.name).toBe('Carla de Cesaro');
		expect(profile!.miniTree.children.map(item => item.name)).toEqual(['Eduardo de Cesaro', 'Gabriel de Cesaro']);
	});
});
