import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FamilyGraphService, PersonNode } from '../src/core/family-graph';
import { buildHeritageTreeModel, formatLifeLabel } from '../src/ui/views/heritage-tree/heritage-tree-model';
import type { HeritagePersonCard } from '../src/ui/views/heritage-tree/types';

function label(
	birthDate?: string,
	deathDate?: string,
	living?: boolean,
	view: 'family' | 'pedigree' | 'fan' = 'family',
	today?: Date
): string {
	const person = {
		crId: 'person',
		name: 'Pessoa',
		birthDate,
		deathDate,
		cr_living: living,
		fatherCrId: null,
		motherCrId: null,
		spouseCrIds: [],
		childrenCrIds: [],
	} as unknown as PersonNode;
	const graph = {
		getPersonByCrId: (id: string) => id === 'person' ? person : undefined,
		getAllPeople: () => [person],
		ensureCacheLoaded() {},
	} as unknown as FamilyGraphService;
	const model = buildHeritageTreeModel({
		familyGraph: graph, rootCrId: 'person', view, generations: 1,
	});
	const card = model!.people[0];
	return today ? formatLifeLabel(card, today) : formatLifeLabel(card);
}

afterEach(() => {
	vi.useRealTimers();
});

describe('heritage life dates', () => {
	const today = new Date(2027, 0, 1, 12);

	it.each(['family', 'pedigree', 'fan'] as const)('shows full birth dates and current age in %s', view => {
		expect(label('1994-11-21', undefined, undefined, view, today)).toBe('21/11/1994 · 32 anos');
	});

	it('uses the current date by default and changes age on the birthday', () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(2026, 10, 20, 23, 30));
		expect(label('1994-11-21')).toBe('21/11/1994 · 31 anos');
		vi.setSystemTime(new Date(2026, 10, 21, 0, 10));
		expect(label('1994-11-21')).toBe('21/11/1994 · 32 anos');
	});

	it('shows approximate ages for year-only and circa dates', () => {
		expect(label('1956', undefined, undefined, 'family', new Date(2026, 5, 1))).toBe('1956 · ~70 anos');
		expect(label('c. 1956', undefined, undefined, 'family', today)).toBe('1956 · ~71 anos');
		expect(label('ABT 1956', undefined, undefined, 'family', today)).toBe('1956 · ~71 anos');
		expect(label('1956-03', undefined, undefined, 'family', today)).toBe('03/1956 · ~70 anos');
	});

	it('leaves the date line empty for a living person without a birth date', () => {
		expect(label(undefined, undefined, true, 'family', today)).toBe('');
		expect(label('', undefined, undefined, 'family', today)).toBe('');
	});

	it('shows birth, death and age at death', () => {
		expect(label('1956', '1997', undefined, 'family', today)).toBe('1956 – 1997 · ~41 anos');
		expect(label('1956-11-21', '1997-11-20', undefined, 'family', today))
			.toBe('21/11/1956 – 20/11/1997 · 40 anos');
		expect(label('1956-11-21', '1997-11-21', undefined, 'family', today))
			.toBe('21/11/1956 – 21/11/1997 · 41 anos');
		expect(label('1982-11-16', '1992', undefined, 'family', today))
			.toBe('16/11/1982 – 1992 · ~10 anos');
	});

	it('marks deceased people when dates are missing', () => {
		expect(label('1956', undefined, false, 'family', today)).toBe('1956 – ?');
		expect(label('1956-02-03', undefined, false, 'family', today)).toBe('03/02/1956 – ?');
		expect(label(undefined, undefined, false, 'family', today)).toBe('†');
		expect(label(undefined, '1997', false, 'family', today)).toBe('† 1997');
	});

	it('supports Brazilian and other written date formats', () => {
		expect(label('21/11/1994', undefined, undefined, 'family', today)).toBe('21/11/1994 · 32 anos');
		expect(label('21 NOV 1994', undefined, undefined, 'family', today)).toBe('21/11/1994 · 32 anos');
		expect(label('21 de novembro de 1994', undefined, undefined, 'family', today)).toBe('21/11/1994 · 32 anos');
		expect(label('1994-11-21T10:30:00', undefined, undefined, 'family', today)).toBe('21/11/1994 · 32 anos');
	});

	it('handles leap days, singular ages and inconsistent dates', () => {
		expect(label('2000-02-29', undefined, undefined, 'family', new Date(2024, 1, 29))).toBe('29/02/2000 · 24 anos');
		expect(label('2000-02-29', undefined, undefined, 'family', new Date(2025, 1, 28))).toBe('29/02/2000 · 24 anos');
		expect(label('2000-02-29', undefined, undefined, 'family', new Date(2025, 2, 1))).toBe('29/02/2000 · 25 anos');
		expect(label('2026-01-01', undefined, undefined, 'family', today)).toBe('01/01/2026 · 1 ano');
		expect(label('2030', undefined, undefined, 'family', today)).toBe('2030');
		expect(label('1997', '1956', undefined, 'family', today)).toBe('1997 – 1956');
	});

	it('supports cards that only provide years', () => {
		const card = { birthYear: '1956', deathYear: null, isLiving: true } as HeritagePersonCard;
		expect(formatLifeLabel(card, new Date(2026, 5, 1))).toBe('1956 · ~70 anos');
	});
});
