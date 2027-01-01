/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call -- Obsidian mock surfaces */
import { describe, expect, it } from 'vitest';
import { App, TFile, makeTFile } from 'obsidian';
import { FamilyGraphService } from '../src/core/family-graph';
import { parseMediaRefs } from '../src/core/media-service';
import { resolveChartRootCrId } from '../src/core/chart-root-resolver';
import { DEFAULT_SETTINGS, type CanvasRootsSettings } from '../src/settings';
import { buildHeritageTreeModel } from '../src/ui/views/heritage-tree/heritage-tree-model';

/**
 * Fixture mirroring Eduardo's Portuguese frontmatter vault:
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
	eduardo: TFile;
	rudimar: TFile;
	carla: TFile;
} {
	const eduardo = makeTFile({
		path: 'Pessoas/Eduardo de Cesaro.md',
		basename: 'Eduardo de Cesaro',
		extension: 'md',
	});
	const rudimar = makeTFile({
		path: 'Pessoas/Rudimar Ebone Amarante.md',
		basename: 'Rudimar Ebone Amarante',
		extension: 'md',
	});
	const carla = makeTFile({
		path: 'Pessoas/Carla de Cesaro.md',
		basename: 'Carla de Cesaro',
		extension: 'md',
	});

	app.vault.files.set(eduardo.path, eduardo);
	app.vault.files.set(rudimar.path, rudimar);
	app.vault.files.set(carla.path, carla);

	app.metadataCache._setFrontmatter(eduardo, {
		type: 'pessoa',
		cr_type: 'person',
		cr_id: 'eduardo-de-cesaro',
		name: 'Eduardo de Cesaro',
		tipo: 'pessoa',
		apelido: ['Duda'],
		nascimento: '',
		pai: '[[Rudimar Ebone Amarante]]',
		mae: '[[Carla de Cesaro]]',
		conjuge: [],
		filhos: [],
		lado: ['paterno', 'materno'],
		status: 'vivo',
		foto: '[[Fotos/Eduardo.jpg]]',
	});

	app.metadataCache._setFrontmatter(rudimar, {
		cr_type: 'person',
		cr_id: 'rudimar-ebone-amarante',
		name: 'Rudimar Ebone Amarante',
		nascimento: 1977,
		conjuge: ['[[Carla de Cesaro]]'],
		filhos: ['[[Eduardo de Cesaro]]'],
		pai: '',
		mae: '',
	});

	app.metadataCache._setFrontmatter(carla, {
		cr_type: 'person',
		cr_id: 'carla-de-cesaro',
		name: 'Carla de Cesaro',
		pai: '',
		mae: '',
		conjuge: ['[[Rudimar Ebone Amarante]]'],
		filhos: ['[[Eduardo de Cesaro]]'],
	});

	return { eduardo, rudimar, carla };
}

describe('Portuguese frontmatter fixture (Eduardo vault)', () => {
	it('resolves pai/mae when stored as single-item Obsidian list properties', () => {
		const app = new App();
		const eduardo = makeTFile({
			path: 'Pessoas/Eduardo List.md',
			basename: 'Eduardo List',
			extension: 'md',
		});
		const rudimar = makeTFile({
			path: 'Pessoas/Rudimar List.md',
			basename: 'Rudimar List',
			extension: 'md',
		});
		const carla = makeTFile({
			path: 'Pessoas/Carla List.md',
			basename: 'Carla List',
			extension: 'md',
		});
		app.vault.files.set(eduardo.path, eduardo);
		app.vault.files.set(rudimar.path, rudimar);
		app.vault.files.set(carla.path, carla);
		app.metadataCache._setFrontmatter(rudimar, {
			cr_type: 'person',
			cr_id: 'rudimar-list',
			name: 'Rudimar List',
		});
		app.metadataCache._setFrontmatter(carla, {
			cr_type: 'person',
			cr_id: 'carla-list',
			name: 'Carla List',
		});
		app.metadataCache._setFrontmatter(eduardo, {
			cr_type: 'person',
			cr_id: 'eduardo-list',
			name: 'Eduardo List',
			pai: ['[[Rudimar List]]'],
			mae: ['[[Carla List]]'],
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

		const node = privates(service).extractPersonNode(eduardo) as {
			fatherCrId?: string;
			motherCrId?: string;
		} | null;
		expect(node?.fatherCrId).toBe('rudimar-list');
		expect(node?.motherCrId).toBe('carla-list');
	});

	it('resolves pai/mae/conjuge/filhos aliases and wikilink relations', () => {
		const app = new App();
		const { eduardo, rudimar } = seedFamily(app);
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

		const eduardoNode = privates(service).extractPersonNode(eduardo) as {
			crId: string;
			fatherCrId?: string;
			motherCrId?: string;
			birthDate?: string;
			media?: string[];
		} | null;
		const rudimarNode = privates(service).extractPersonNode(rudimar) as {
			birthDate?: string;
			spouseCrIds: string[];
			childrenCrIds: string[];
		} | null;

		expect(eduardoNode).not.toBeNull();
		expect(eduardoNode?.fatherCrId).toBe('rudimar-ebone-amarante');
		expect(eduardoNode?.motherCrId).toBe('carla-de-cesaro');
		expect(eduardoNode?.media).toEqual(['[[Fotos/Eduardo.jpg]]']);

		expect(rudimarNode).not.toBeNull();
		expect(rudimarNode?.birthDate).toBe('1977');
		expect(rudimarNode?.spouseCrIds).toContain('carla-de-cesaro');
		expect(rudimarNode?.childrenCrIds).toContain('eduardo-de-cesaro');
	});

	it('resolves wikilinks without PersonIndexService via metadata link dest', () => {
		const app = new App();
		seedFamily(app);
		const service = new FamilyGraphService(app);
		service.setPropertyAliases(portugueseAliases());

		const crId = privates(service).extractCrIdFromWikilink('[[Rudimar Ebone Amarante]]');
		expect(crId).toBe('rudimar-ebone-amarante');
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
			rootCrId: 'eduardo-de-cesaro',
			view: 'family',
			generations: 5,
		});

		expect(model).not.toBeNull();
		expect(model!.people.some(p => p.crId === 'eduardo-de-cesaro')).toBe(true);
		expect(model!.people.some(p => p.crId === 'rudimar-ebone-amarante')).toBe(true);
		expect(model!.people.some(p => p.crId === 'carla-de-cesaro')).toBe(true);

		const eduardo = model!.people.find(p => p.crId === 'eduardo-de-cesaro')!;
		expect(eduardo.fatherCrId).toBe('rudimar-ebone-amarante');
		expect(eduardo.motherCrId).toBe('carla-de-cesaro');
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
			defaultRootPersonCrId: 'eduardo-de-cesaro',
		} as CanvasRootsSettings;

		const crId = resolveChartRootCrId({
			app,
			settings,
			familyGraph: service,
			ignoreActiveNote: true,
		});
		expect(crId).toBe('eduardo-de-cesaro');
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
		expect(['carla-de-cesaro', 'eduardo-de-cesaro', 'rudimar-ebone-amarante']).toContain(crId);
	});

	it('resolves accented/parenthetical names, MyHeritage foto paths, and full family network', () => {
		const app = new App();
		const folder = '02 - Areas/Família/Árvore genealógica/Pessoas';
		const giovanni = makeTFile({
			path: `${folder}/Giovanni (João) Rodegher.md`,
			basename: 'Giovanni (João) Rodegher',
			extension: 'md',
		});
		const angela = makeTFile({
			path: `${folder}/Angela (mãe de Anna Paternoster).md`,
			basename: 'Angela (mãe de Anna Paternoster)',
			extension: 'md',
		});
		const armando = makeTFile({
			path: `${folder}/Armando de Cesaro (irmão de Modesto).md`,
			basename: 'Armando de Cesaro (irmão de Modesto)',
			extension: 'md',
		});
		const elisa = makeTFile({
			path: `${folder}/Elisa Silvestrin.md`,
			basename: 'Elisa Silvestrin',
			extension: 'md',
		});
		const child = makeTFile({
			path: `${folder}/Anna Paternoster.md`,
			basename: 'Anna Paternoster',
			extension: 'md',
		});

		for (const f of [giovanni, angela, armando, elisa, child]) {
			app.vault.files.set(f.path, f);
		}

		// YAML-quoted wikilinks arrive in frontmatter without the surrounding quotes
		app.metadataCache._setFrontmatter(giovanni, {
			cr_type: 'person',
			cr_id: 'giovanni-joao-rodegher',
			name: 'Giovanni (João) Rodegher',
			conjuge: ['[[Angela (mãe de Anna Paternoster)]]'],
			filhos: ['[[Anna Paternoster]]'],
		});
		app.metadataCache._setFrontmatter(angela, {
			cr_type: 'person',
			cr_id: 'angela-mae-de-anna-paternoster',
			name: 'Angela (mãe de Anna Paternoster)',
			conjuge: ['[[Giovanni (João) Rodegher]]'],
			filhos: ['[[Anna Paternoster]]'],
		});
		app.metadataCache._setFrontmatter(armando, {
			cr_type: 'person',
			cr_id: 'armando-de-cesaro-irmao-de-modesto',
			name: 'Armando de Cesaro (irmão de Modesto)',
			pai: '',
			mae: '',
			conjuge: ['[[Elisa Silvestrin]]'],
		});
		app.metadataCache._setFrontmatter(elisa, {
			cr_type: 'person',
			cr_id: 'elisa-silvestrin',
			name: 'Elisa Silvestrin',
			foto: '[[Fotos/MyHeritage/Elisa Silvestrin - Elisa Silvestrin.jpg]]',
			conjuge: ['[[Armando de Cesaro (irmão de Modesto)]]'],
		});
		app.metadataCache._setFrontmatter(child, {
			cr_type: 'person',
			cr_id: 'anna-paternoster',
			name: 'Anna Paternoster',
			pai: '[[Giovanni (João) Rodegher]]',
			mae: '[[Angela (mãe de Anna Paternoster)]]',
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

		const giovanniNode = service.getPersonByCrId('giovanni-joao-rodegher');
		expect(giovanniNode?.name).toContain('João');
		expect(giovanniNode?.file.path).toContain('Árvore genealógica');

		const elisaNode = privates(service).extractPersonNode(elisa) as { media?: string[] } | null;
		expect(elisaNode?.media?.[0]).toContain('Elisa Silvestrin - Elisa Silvestrin.jpg');

		const model = buildHeritageTreeModel({
			familyGraph: service,
			rootCrId: 'giovanni-joao-rodegher',
			view: 'family',
			generations: 5,
		});
		expect(model).not.toBeNull();
		const ids = new Set(model!.people.map(p => p.crId));
		expect(ids.has('giovanni-joao-rodegher')).toBe(true);
		expect(ids.has('angela-mae-de-anna-paternoster')).toBe(true);
		expect(ids.has('anna-paternoster')).toBe(true);
		// Spouse of a collateral relative is reached through the connected network
		// when linked; Armando is linked via Elisa only — include when related.
		expect(model!.visibleCount).toBeGreaterThanOrEqual(3);
		expect(model!.totalPeople).toBe(5);
	});
});
