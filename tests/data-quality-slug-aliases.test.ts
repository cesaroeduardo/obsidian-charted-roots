import { describe, expect, it } from 'vitest';
import { App, makeTFile } from 'obsidian';
import { DataQualityService, type DataQualityIssue, type DataQualitySummary } from '../src/core/data-quality';
import type { PersonNode } from '../src/core/family-graph';
import type { CanvasRootsSettings } from '../src/settings';
import type { PersonIndexService } from '../src/core/person-index-service';

const aliases = {
	nascimento: 'born',
	falecimento: 'died',
	sexo: 'sex',
	pai: 'father',
	mae: 'mother',
	conjuge: 'spouse',
	filhos: 'child',
};

function person(partial: Partial<PersonNode> & { path: string; crId: string }): PersonNode {
	const file = makeTFile({ path: partial.path, basename: partial.path.split('/').pop()!.replace(/\.md$/, ''), extension: 'md' });
	return {
		name: partial.crId,
		stepfatherCrIds: [],
		stepmotherCrIds: [],
		adoptiveParentCrIds: [],
		adoptedChildCrIds: [],
		parentCrIds: [],
		spouseCrIds: [],
		childrenCrIds: [],
		file,
		...partial,
	} as PersonNode;
}

function service(app: App = new App()): DataQualityService {
	return new DataQualityService(
		app,
		{ propertyAliases: aliases } as unknown as CanvasRootsSettings,
		{} as never,
		{} as never
	);
}

function call<T>(svc: DataQualityService, method: string, ...args: unknown[]): T {
	return (svc as unknown as Record<string, (...a: unknown[]) => T>)[method](...args);
}

describe('data quality slug cr_ids and Portuguese aliases', () => {
	it('accepts a custom slug that resolves and only flags format when it does not', () => {
		const ernesto = person({ path: 'Pessoas/Ernesto.md', crId: 'ernesto-de-cordova' });
		const ricardo = person({
			path: 'Pessoas/Ricardo.md',
			crId: 'ricardo-elias-almeida',
			fatherCrId: 'ernesto-de-cordova',
			motherCrId: 'missing-parent',
			spouseCrIds: ['not a slug!!!'],
			childrenCrIds: ['abc-123-def-456'],
		});
		const people = new Map<string, PersonNode>([
			[ernesto.crId, ernesto],
			[ricardo.crId, ricardo],
		]);

		const issues = call<DataQualityIssue[]>(service(), 'checkOrphanReferences', ricardo, people);
		const codes = issues.map(issue => issue.code);
		expect(codes.filter(code => code === 'ORPHAN_MOTHER_REF')).toHaveLength(1);
		expect(codes).toContain('ORPHAN_CHILD_REF');
		expect(codes).not.toContain('ORPHAN_FATHER_REF');
		expect(issues.filter(issue => issue.code === 'CORRUPT_CRID_FORMAT').map(issue => issue.details?.corruptCrId)).toEqual(['not a slug!!!']);
	});

	it('reads nascimento/falecimento/sexo through property aliases', () => {
		const app = new App();
		const node = person({ path: 'Pessoas/Celina.md', crId: 'celina-de-cordova' });
		app.metadataCache._setFrontmatter(node.file, {
			nascimento: '15 Mar 1920',
			falecimento: 'not-a-date',
			sexo: 'desconhecido',
		});
		const issues = call<DataQualityIssue[]>(service(app), 'checkDataFormat', node);
		expect(issues.filter(issue => issue.code === 'NON_STANDARD_DATE')).toHaveLength(2);
		expect(issues.some(issue => issue.code === 'INVALID_GENDER')).toBe(true);
	});

	it('checks pai/mae/filhos wikilinks instead of only canonical keys', () => {
		const app = new App();
		const node = person({ path: 'Pessoas/Ernesto.md', crId: 'ernesto-de-cordova' });
		app.metadataCache._setFrontmatter(node.file, {
			pai: '[[Ricardo Elias Almeida]]',
			filhos: ['[[Adriana Pedrosa]]'],
		});
		const index = {
			hasAmbiguousFilename: (name: string) => name === 'Ricardo Elias Almeida',
			getFilesWithBasename: () => [{}, {}],
			getCrIdByWikilink: (name: string) => (name === 'Adriana Pedrosa' ? 'adriana-pedrosa' : null),
		} as unknown as PersonIndexService;
		const svc = service(app);
		svc.setPersonIndex(index);

		const ambiguous = call<DataQualityIssue[]>(svc, 'checkAmbiguousWikilinks', node);
		expect(ambiguous.some(issue => issue.code === 'AMBIGUOUS_WIKILINK')).toBe(true);

		const missing = call<DataQualityIssue[]>(svc, 'checkMissingRelationshipIds', node);
		expect(missing.some(issue => issue.code === 'MISSING_RELATIONSHIP_ID' && issue.details?.field === 'children')).toBe(true);
	});

	it('keeps NO_BIRTH_DATE and NO_PARENTS out of the score penalty', () => {
		const a = person({ path: 'Pessoas/A.md', crId: 'person-a' });
		const b = person({ path: 'Pessoas/B.md', crId: 'person-b' });
		const infos = [a, b].flatMap(node => call<DataQualityIssue[]>(service(), 'checkMissingData', node));
		const error: DataQualityIssue = {
			code: 'CORRUPT_CRID_FORMAT',
			message: 'bad',
			severity: 'error',
			category: 'orphan_reference',
			person: a,
		};
		const summary = call<DataQualitySummary>(service(), 'calculateSummary', [a, b], [...infos, error]);
		expect(summary.bySeverity.info).toBeGreaterThan(0);
		expect(summary.bySeverity.error).toBe(1);
		// One error (10) plus NO_GENDER infos (2). Birth/parent infos are excluded.
		// (12 / 2 people) * 10 = 60 → score 40. Counting birth/parent infos would be lower.
		expect(summary.qualityScore).toBe(40);
	});
});
