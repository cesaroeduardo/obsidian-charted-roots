/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call -- Obsidian mock surfaces */
import { describe, expect, it } from 'vitest';
import { App, TFile, makeTFile } from 'obsidian';
import { FamilyGraphService } from '../src/core/family-graph';
import { parseMediaRefs } from '../src/core/media-service';
import { resolveChartRootCrId } from '../src/core/chart-root-resolver';
import { DEFAULT_SETTINGS, type CanvasRootsSettings } from '../src/settings';
import { buildHeritageTreeModel } from '../src/ui/views/heritage-tree/heritage-tree-model';

/**
 * Fixture mirroring Ernesto's Portuguese frontmatter vault:
 * aliases pai/mae/conjuge/filhos, wikilink relations, numeric birth year,
 * empty strings/arrays, and foto for media.
 */

interface PrivateAccess {
	extractPersonNode: (file: TFile) => unknown;
	extractCrIdFromWikilink: (value: unknown) => string | null;
	parseMediaProperty: (fm: Record<string, unknown>) => string[];
}

function privates(service: FamilyGraphService): PrivateAccess {
	return service as unknown as PrivateAccess;
}

function portugueseAliases(): Record<string, string> {
	return {
		pai: 'father',
		mae: 'mother',
		conjuge: 'spouse',
		filhos: 'child',
		nascimento: 'born',
		falecimento: 'died',
		local_nascimento: 'birth_place',
		local_falecimento: 'death_place',
		apelido: 'nickname',
		profissao: 'occupation',
		religiao: 'religion',
		sepultamento: 'burial_date',
		local_sepultamento: 'burial_place',
		foto: 'media',
	};
}

function seedFamily(app: App): {
	ernesto: TFile;
	ricardo: TFile;
	celina: TFile;
} {
	const ernesto = makeTFile({
		path: 'Pessoas/Ernesto de Cordova.md',
		basename: 'Ernesto de Cordova',
		extension: 'md',
	});
	const ricardo = makeTFile({
		path: 'Pessoas/Ricardo Elias Almeida.md',
		basename: 'Ricardo Elias Almeida',
		extension: 'md',
	});
	const celina = makeTFile({
		path: 'Pessoas/Celina de Cordova.md',
		basename: 'Celina de Cordova',
		extension: 'md',
	});

	app.vault.files.set(ernesto.path, ernesto);
	app.vault.files.set(ricardo.path, ricardo);
	app.vault.files.set(celina.path, celina);

	app.metadataCache._setFrontmatter(ernesto, {
		type: 'pessoa',
		cr_type: 'person',
		cr_id: 'ernesto-de-cordova',
		name: 'Ernesto de Cordova',
		tipo: 'pessoa',
		apelido: ['Nene'],
		nascimento: '',
		pai: '[[Ricardo Elias Almeida]]',
		mae: '[[Celina de Cordova]]',
		conjuge: [],
		filhos: [],
		lado: ['paterno', 'materno'],
		status: 'vivo',
		foto: '[[Fotos/Ernesto.jpg]]',
	});

	app.metadataCache._setFrontmatter(ricardo, {
		cr_type: 'person',
		cr_id: 'ricardo-elias-almeida',
		name: 'Ricardo Elias Almeida',
		nascimento: 1977,
		conjuge: ['[[Celina de Cordova]]'],
		filhos: ['[[Ernesto de Cordova]]'],
		pai: '',
		mae: '',
	});

	app.metadataCache._setFrontmatter(celina, {
		cr_type: 'person',
		cr_id: 'celina-de-cordova',
		name: 'Celina de Cordova',
		pai: '',
		mae: '',
		conjuge: ['[[Ricardo Elias Almeida]]'],
		filhos: ['[[Ernesto de Cordova]]'],
	});

	return { ernesto, ricardo, celina };
}

describe('Portuguese frontmatter fixture (Ernesto vault)', () => {
	it('resolves pai/mae when stored as single-item Obsidian list properties', () => {
		const app = new App();
		const ernesto = makeTFile({
			path: 'Pessoas/Ernesto List.md',
			basename: 'Ernesto List',
			extension: 'md',
		});
		const ricardo = makeTFile({
			path: 'Pessoas/Ricardo List.md',
			basename: 'Ricardo List',
			extension: 'md',
		});
		const celina = makeTFile({
			path: 'Pessoas/Celina List.md',
			basename: 'Celina List',
			extension: 'md',
		});
		app.vault.files.set(ernesto.path, ernesto);
		app.vault.files.set(ricardo.path, ricardo);
		app.vault.files.set(celina.path, celina);
		app.metadataCache._setFrontmatter(ricardo, {
			cr_type: 'person',
			cr_id: 'ricardo-list',
			name: 'Ricardo List',
		});
		app.metadataCache._setFrontmatter(celina, {
			cr_type: 'person',
			cr_id: 'celina-list',
			name: 'Celina List',
		});
		app.metadataCache._setFrontmatter(ernesto, {
			cr_type: 'person',
			cr_id: 'ernesto-list',
			name: 'Ernesto List',
			pai: ['[[Ricardo List]]'],
			mae: ['[[Celina List]]'],
		});

		const service = new FamilyGraphService(app);
		service.setPropertyAliases(portugueseAliases());
		service.setSettings({
			...DEFAULT_SETTINGS,
			propertyAliases: portugueseAliases(),
			noteTypeDetection: {
				enableTagDetection: true,
				primaryTypeProperty: 'cr_type',
			},
		});

		const node = privates(service).extractPersonNode(ernesto) as {
			fatherCrId?: string;
			motherCrId?: string;
		} | null;
		expect(node?.fatherCrId).toBe('ricardo-list');
		expect(node?.motherCrId).toBe('celina-list');
	});

	it('resolves pai/mae/conjuge/filhos aliases and wikilink relations', () => {
		const app = new App();
		const { ernesto, ricardo } = seedFamily(app);
		const service = new FamilyGraphService(app);
		service.setPropertyAliases(portugueseAliases());
		service.setSettings({
			...DEFAULT_SETTINGS,
			propertyAliases: portugueseAliases(),
			noteTypeDetection: {
				enableTagDetection: true,
				primaryTypeProperty: 'cr_type',
			},
		});

		const ernestoNode = privates(service).extractPersonNode(ernesto) as {
			crId: string;
			fatherCrId?: string;
			motherCrId?: string;
			birthDate?: string;
			media?: string[];
		} | null;
		const ricardoNode = privates(service).extractPersonNode(ricardo) as {
			birthDate?: string;
			spouseCrIds: string[];
			childrenCrIds: string[];
		} | null;

		expect(ernestoNode).not.toBeNull();
		expect(ernestoNode?.fatherCrId).toBe('ricardo-elias-almeida');
		expect(ernestoNode?.motherCrId).toBe('celina-de-cordova');
		expect(ernestoNode?.media).toEqual(['[[Fotos/Ernesto.jpg]]']);

		expect(ricardoNode).not.toBeNull();
		expect(ricardoNode?.birthDate).toBe('1977');
		expect(ricardoNode?.spouseCrIds).toContain('celina-de-cordova');
		expect(ricardoNode?.childrenCrIds).toContain('ernesto-de-cordova');
	});

	it('resolves wikilinks without PersonIndexService via metadata link dest', () => {
		const app = new App();
		seedFamily(app);
		const service = new FamilyGraphService(app);
		service.setPropertyAliases(portugueseAliases());

		const crId = privates(service).extractCrIdFromWikilink('[[Ricardo Elias Almeida]]');
		expect(crId).toBe('ricardo-elias-almeida');
	});

	it('parses foto as media with or without alias, including embeds', () => {
		const app = new App();
		const service = new FamilyGraphService(app);

		expect(privates(service).parseMediaProperty({ foto: '[[Fotos/A.jpg]]' })).toEqual([
			'[[Fotos/A.jpg]]',
		]);
		expect(parseMediaRefs('![[Fotos/B.jpg]]')).toEqual(['[[Fotos/B.jpg]]']);

		service.setPropertyAliases({ foto: 'media' });
		expect(privates(service).parseMediaProperty({ foto: ['[[Fotos/C.jpg]]'] })).toEqual([
			'[[Fotos/C.jpg]]',
		]);
	});

	it('builds a heritage tree with parent links from the fixture', () => {
		const app = new App();
		seedFamily(app);
		const service = new FamilyGraphService(app);
		service.setPropertyAliases(portugueseAliases());
		service.setSettings({
			...DEFAULT_SETTINGS,
			propertyAliases: portugueseAliases(),
			noteTypeDetection: {
				enableTagDetection: true,
				primaryTypeProperty: 'cr_type',
			},
		});
		service.ensureCacheLoaded();

		const model = buildHeritageTreeModel({
			familyGraph: service,
			rootCrId: 'ernesto-de-cordova',
			view: 'family',
			generations: 5,
		});

		expect(model).not.toBeNull();
		expect(model!.people.some(p => p.crId === 'ernesto-de-cordova')).toBe(true);
		expect(model!.people.some(p => p.crId === 'ricardo-elias-almeida')).toBe(true);
		expect(model!.people.some(p => p.crId === 'celina-de-cordova')).toBe(true);

		const ernesto = model!.people.find(p => p.crId === 'ernesto-de-cordova')!;
		expect(ernesto.fatherCrId).toBe('ricardo-elias-almeida');
		expect(ernesto.motherCrId).toBe('celina-de-cordova');
	});

	it('resolves default chart root from settings cr_id', () => {
		const app = new App();
		seedFamily(app);
		const service = new FamilyGraphService(app);
		service.setPropertyAliases(portugueseAliases());
		service.setSettings({
			...DEFAULT_SETTINGS,
			propertyAliases: portugueseAliases(),
			noteTypeDetection: {
				enableTagDetection: true,
				primaryTypeProperty: 'cr_type',
			},
		});
		service.ensureCacheLoaded();

		const settings = {
			...DEFAULT_SETTINGS,
			defaultRootPersonCrId: 'ernesto-de-cordova',
		} as CanvasRootsSettings;

		const crId = resolveChartRootCrId({
			app,
			settings,
			familyGraph: service,
			ignoreActiveNote: true,
		});
		expect(crId).toBe('ernesto-de-cordova');
	});

	it('falls back to a person when no root is configured', () => {
		const app = new App();
		seedFamily(app);
		const service = new FamilyGraphService(app);
		service.setSettings({
			...DEFAULT_SETTINGS,
			noteTypeDetection: {
				enableTagDetection: true,
				primaryTypeProperty: 'cr_type',
			},
		});
		service.setPropertyAliases(portugueseAliases());
		service.ensureCacheLoaded();

		const crId = resolveChartRootCrId({
			app,
			settings: DEFAULT_SETTINGS,
			familyGraph: service,
			ignoreActiveNote: true,
		});
		expect(crId).toBeTruthy();
		expect(['celina-de-cordova', 'ernesto-de-cordova', 'ricardo-elias-almeida']).toContain(crId);
	});

	it('resolves accented/parenthetical names, MyHeritage foto paths, and full family network', () => {
		const app = new App();
		const folder = 'Demo/Família/Árvore genealógica/Pessoas';
		const gustavo = makeTFile({
			path: `${folder}/Gustavo (João) Rinaldo.md`,
			basename: 'Gustavo (João) Rinaldo',
			extension: 'md',
		});
		const alice = makeTFile({
			path: `${folder}/Alice (mãe de Adriana Pedrosa).md`,
			basename: 'Alice (mãe de Adriana Pedrosa)',
			extension: 'md',
		});
		const augusto = makeTFile({
			path: `${folder}/Augusto de Cordova (irmão de Marcelo).md`,
			basename: 'Augusto de Cordova (irmão de Marcelo)',
			extension: 'md',
		});
		const ester = makeTFile({
			path: `${folder}/Ester Salgado.md`,
			basename: 'Ester Salgado',
			extension: 'md',
		});
		const child = makeTFile({
			path: `${folder}/Adriana Pedrosa.md`,
			basename: 'Adriana Pedrosa',
			extension: 'md',
		});

		for (const f of [gustavo, alice, augusto, ester, child]) {
			app.vault.files.set(f.path, f);
		}

		// YAML-quoted wikilinks arrive in frontmatter without the surrounding quotes
		app.metadataCache._setFrontmatter(gustavo, {
			cr_type: 'person',
			cr_id: 'gustavo-joao-rinaldo',
			name: 'Gustavo (João) Rinaldo',
			conjuge: ['[[Alice (mãe de Adriana Pedrosa)]]'],
			filhos: ['[[Adriana Pedrosa]]'],
		});
		app.metadataCache._setFrontmatter(alice, {
			cr_type: 'person',
			cr_id: 'alice-mae-de-adriana-pedrosa',
			name: 'Alice (mãe de Adriana Pedrosa)',
			conjuge: ['[[Gustavo (João) Rinaldo]]'],
			filhos: ['[[Adriana Pedrosa]]'],
		});
		app.metadataCache._setFrontmatter(augusto, {
			cr_type: 'person',
			cr_id: 'augusto-de-cordova-irmao-de-marcelo',
			name: 'Augusto de Cordova (irmão de Marcelo)',
			pai: '',
			mae: '',
			conjuge: ['[[Ester Salgado]]'],
		});
		app.metadataCache._setFrontmatter(ester, {
			cr_type: 'person',
			cr_id: 'ester-salgado',
			name: 'Ester Salgado',
			foto: '[[Fotos/Album/Ester Salgado - Ester Salgado.jpg]]',
			conjuge: ['[[Augusto de Cordova (irmão de Marcelo)]]'],
		});
		app.metadataCache._setFrontmatter(child, {
			cr_type: 'person',
			cr_id: 'adriana-pedrosa',
			name: 'Adriana Pedrosa',
			pai: '[[Gustavo (João) Rinaldo]]',
			mae: '[[Alice (mãe de Adriana Pedrosa)]]',
		});

		const service = new FamilyGraphService(app);
		service.setPropertyAliases(portugueseAliases());
		service.setSettings({
			...DEFAULT_SETTINGS,
			propertyAliases: portugueseAliases(),
			noteTypeDetection: {
				enableTagDetection: true,
				primaryTypeProperty: 'cr_type',
			},
		});
		service.ensureCacheLoaded();

		const gustavoNode = service.getPersonByCrId('gustavo-joao-rinaldo');
		expect(gustavoNode?.name).toContain('João');
		expect(gustavoNode?.file.path).toContain('Árvore genealógica');

		const esterNode = privates(service).extractPersonNode(ester) as { media?: string[] } | null;
		expect(esterNode?.media?.[0]).toContain('Ester Salgado - Ester Salgado.jpg');

		const model = buildHeritageTreeModel({
			familyGraph: service,
			rootCrId: 'gustavo-joao-rinaldo',
			view: 'family',
			generations: 5,
		});
		expect(model).not.toBeNull();
		const ids = new Set(model!.people.map(p => p.crId));
		expect(ids.has('gustavo-joao-rinaldo')).toBe(true);
		expect(ids.has('alice-mae-de-adriana-pedrosa')).toBe(true);
		expect(ids.has('adriana-pedrosa')).toBe(true);
		// Spouse of a collateral relative is reached through the connected network
		// when linked; Augusto is linked via Ester only — include when related.
		expect(model!.visibleCount).toBeGreaterThanOrEqual(3);
		expect(model!.totalPeople).toBe(5);
	});

	it('resolves built-in PT-BR aliases out of the box with default settings and empty peopleFolder', () => {
		const app = new App();
		const filho = makeTFile({
			path: '02 - Areas/Familia/Arvore/Pessoas/Lucas Mendes.md',
			basename: 'Lucas Mendes',
			extension: 'md',
		});
		const pai = makeTFile({
			path: '02 - Areas/Familia/Arvore/Pessoas/Carlos Mendes.md',
			basename: 'Carlos Mendes',
			extension: 'md',
		});
		const mae = makeTFile({
			path: 'Outro/Pasta/Helena Costa.md',
			basename: 'Helena Costa',
			extension: 'md',
		});
		app.vault.files.set(filho.path, filho);
		app.vault.files.set(pai.path, pai);
		app.vault.files.set(mae.path, mae);

		app.metadataCache._setFrontmatter(pai, {
			cr_type: 'person',
			cr_id: 'carlos-mendes',
			name: 'Carlos Mendes',
			nascimento: '1950-04-10',
			falecimento: '2020-08-15',
			local_nascimento: 'Passo Fundo, RS',
			local_falecimento: 'Porto Alegre, RS',
			sepultamento: '2020-08-16',
			local_sepultamento: 'Cemiterio Municipal',
			apelido: 'Carlinhos',
			profissao: 'Carpinteiro',
			religiao: 'Catolica',
			conjuge: ['[[Helena Costa]]'],
			filhos: ['[[Lucas Mendes]]'],
		});
		app.metadataCache._setFrontmatter(mae, {
			cr_type: 'person',
			cr_id: 'helena-costa',
			name: 'Helena Costa',
			'cônjuge': ['[[Carlos Mendes]]'],
			'profissão': 'Professora',
			'religião': 'Catolica',
			filhos: ['[[Lucas Mendes]]'],
		});
		app.metadataCache._setFrontmatter(filho, {
			cr_type: 'person',
			cr_id: 'lucas-mendes',
			name: 'Lucas Mendes',
			pai: '[[Carlos Mendes]]',
			'mãe': '[[Helena Costa]]',
		});

		// Default settings: no propertyAliases configured, empty peopleFolder
		const service = new FamilyGraphService(app);
		service.setSettings({
			...DEFAULT_SETTINGS,
			peopleFolder: '',
			propertyAliases: {},
		});
		service.ensureCacheLoaded();

		// All notes found anywhere in the vault
		expect(service.getAllPeople().length).toBe(3);

		const lucasNode = service.getPersonByCrId('lucas-mendes');
		expect(lucasNode?.fatherCrId).toBe('carlos-mendes');
		expect(lucasNode?.motherCrId).toBe('helena-costa');

		const carlosNode = service.getPersonByCrId('carlos-mendes');
		expect(carlosNode?.birthDate).toBe('1950-04-10');
		expect(carlosNode?.deathDate).toBe('2020-08-15');
		expect(carlosNode?.birthPlace).toBe('Passo Fundo, RS');
		expect(carlosNode?.deathPlace).toBe('Porto Alegre, RS');
		expect(carlosNode?.burialDate).toBe('2020-08-16');
		expect(carlosNode?.burialPlace).toBe('Cemiterio Municipal');
		expect(carlosNode?.nickname).toBe('Carlinhos');
		expect(carlosNode?.occupation).toBe('Carpinteiro');
		expect(carlosNode?.religion).toBe('Catolica');
		expect(carlosNode?.spouseCrIds).toEqual(['helena-costa']);
		expect(carlosNode?.childrenCrIds).toEqual(['lucas-mendes']);

		const helenaNode = service.getPersonByCrId('helena-costa');
		expect(helenaNode?.spouseCrIds).toEqual(['carlos-mendes']);
		expect(helenaNode?.occupation).toBe('Professora');
		expect(helenaNode?.religion).toBe('Catolica');
	});

	it('lets explicit user propertyAliases override built-in PT-BR aliases', () => {
		const app = new App();
		const filho = makeTFile({ path: 'Pessoas/Filho.md', basename: 'Filho', extension: 'md' });
		const paiA = makeTFile({ path: 'Pessoas/Pai A.md', basename: 'Pai A', extension: 'md' });
		const paiB = makeTFile({ path: 'Pessoas/Pai B.md', basename: 'Pai B', extension: 'md' });
		app.vault.files.set(filho.path, filho);
		app.vault.files.set(paiA.path, paiA);
		app.vault.files.set(paiB.path, paiB);

		app.metadataCache._setFrontmatter(paiA, { cr_type: 'person', cr_id: 'pai-a', name: 'Pai A' });
		app.metadataCache._setFrontmatter(paiB, { cr_type: 'person', cr_id: 'pai-b', name: 'Pai B' });
		app.metadataCache._setFrontmatter(filho, {
			cr_type: 'person',
			cr_id: 'filho-override',
			name: 'Filho',
			genitor: '[[Pai A]]',
			pai: '[[Pai B]]',
		});

		const service = new FamilyGraphService(app);
		service.setPropertyAliases({ genitor: 'father', pai: 'stepfather' });
		service.setSettings({
			...DEFAULT_SETTINGS,
			propertyAliases: { genitor: 'father', pai: 'stepfather' },
		});
		service.ensureCacheLoaded();

		const node = service.getPersonByCrId('filho-override');
		expect(node?.fatherCrId).toBe('pai-a');
		expect(node?.stepfatherCrIds).toEqual(['pai-b']);
	});
});
