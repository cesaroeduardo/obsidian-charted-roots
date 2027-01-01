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
});
