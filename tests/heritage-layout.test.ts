import { describe, expect, it } from 'vitest';
import {
	fitText,
	heritageSpacingMetrics,
	layoutFamilyUnits,
	normalizeHeritageSpacing,
	splitPersonName,
	wrapLabelLines,
} from '../src/ui/views/heritage-tree/heritage-layout';

describe('splitPersonName', () => {
	it('puts the given name first and the surnames after', () => {
		expect(splitPersonName('Ernesto de Cordova Almeida')).toEqual({
			given: 'Ernesto',
			surnames: 'de Cordova Almeida',
		});
	});
	it('handles a single name', () => {
		expect(splitPersonName('Maria')).toEqual({ given: 'Maria', surnames: '' });
	});
});

describe('spacing presets', () => {
	it('defaults to comfortable and is wider than the old layout', () => {
		expect(normalizeHeritageSpacing(undefined)).toBe('comfortable');
		expect(normalizeHeritageSpacing('nope')).toBe('comfortable');
		const m = heritageSpacingMetrics('comfortable');
		expect(m.unitGap).toBeGreaterThan(28);
		expect(m.generationGap).toBeGreaterThan(56);
		expect(m.coupleGap).toBeGreaterThan(20);
	});
});

describe('layoutFamilyUnits', () => {
	const W = 200;
	it('centers a couple over its children and keeps siblings apart', () => {
		const units = [
			{ id: 'parents', generation: 0, width: 440, order: 1 },
			{ id: 'c1', generation: 1, width: W, order: 2 },
			{ id: 'c2', generation: 1, width: W, order: 3 },
			{ id: 'c3', generation: 1, width: W, order: 4 },
		];
		const links = [
			{ parentId: 'parents', childId: 'c1' },
			{ parentId: 'parents', childId: 'c2' },
			{ parentId: 'parents', childId: 'c3' },
		];
		const { left } = layoutFamilyUnits(units, links, 64);
		const c1 = left.get('c1')!;
		const c2 = left.get('c2')!;
		const c3 = left.get('c3')!;
		expect(c2 - (c1 + W)).toBeGreaterThanOrEqual(64 - 0.01);
		expect(c3 - (c2 + W)).toBeGreaterThanOrEqual(64 - 0.01);
		const childrenCenter = (c1 + c3 + W) / 2;
		const parentCenter = left.get('parents')! + 220;
		expect(parentCenter).toBeCloseTo(childrenCenter, 5);
	});

	it('centers ancestor couples over their child and separates branches', () => {
		const units = [
			{ id: 'pgf', generation: -2, width: 440, order: 4 },
			{ id: 'mgf', generation: -2, width: 440, order: 6 },
			{ id: 'father', generation: -1, width: W, order: 2 },
			{ id: 'mother', generation: -1, width: W, order: 3 },
			{ id: 'root', generation: 0, width: 440, order: 1 },
		];
		const links = [
			{ parentId: 'pgf', childId: 'father' },
			{ parentId: 'mgf', childId: 'mother' },
			{ parentId: 'root', childId: 'father' },
			{ parentId: 'root', childId: 'mother' },
		];
		// root is generation 0, father is -1, so root is not parent of father by generation rule.
		const { left } = layoutFamilyUnits(units, links, 64);
		const father = left.get('father')!;
		const mother = left.get('mother')!;
		expect(mother - (father + W)).toBeGreaterThanOrEqual(64 - 0.01);
		const pgfCenter = left.get('pgf')! + 220;
		expect(pgfCenter).toBeCloseTo(father + W / 2, 5);
		const mgfCenter = left.get('mgf')! + 220;
		expect(mgfCenter).toBeCloseTo(mother + W / 2, 5);
	});

	it('never overlaps units in the same row', () => {
		const units = [
			{ id: 'a', generation: 0, width: 300, order: 1 },
			{ id: 'b', generation: 0, width: 300, order: 2 },
			{ id: 'a1', generation: 1, width: 200, order: 3 },
			{ id: 'a2', generation: 1, width: 200, order: 4 },
			{ id: 'b1', generation: 1, width: 200, order: 5 },
		];
		const links = [
			{ parentId: 'a', childId: 'a1' },
			{ parentId: 'a', childId: 'a2' },
			{ parentId: 'b', childId: 'b1' },
		];
		const { left } = layoutFamilyUnits(units, links, 50);
		const row0 = ['a', 'b'].map(id => left.get(id)!).sort((x, y) => x - y);
		expect(row0[1] - (row0[0] + 300)).toBeGreaterThanOrEqual(50 - 0.01);
		const row1 = ['a1', 'a2', 'b1'].map(id => ({ id, x: left.get(id)! })).sort((p, q) => p.x - q.x);
		for (let i = 1; i < row1.length; i++) {
			expect(row1[i].x - (row1[i - 1].x + 200)).toBeGreaterThanOrEqual(50 - 0.01);
		}
	});
});

describe('fitText', () => {
	const measure = (s: string) => s.length * 10;
	it('keeps text that fits', () => {
		expect(fitText('Almeida', 100, measure)).toBe('Almeida');
	});
	it('adds an ellipsis when too long', () => {
		const out = fitText('Almeida', 50, measure);
		expect(out.endsWith('…')).toBe(true);
		expect(measure(out)).toBeLessThanOrEqual(50);
	});
});

describe('wrapLabelLines', () => {
	const measure = (s: string) => s.length * 10;
	it('keeps a short surname on one line', () => {
		expect(wrapLabelLines('de Cordova', 120, measure)).toEqual(['de Cordova']);
	});
	it('wraps a long surname instead of cutting it', () => {
		const lines = wrapLabelLines('de Cordova Almeida', 100, measure);
		expect(lines.length).toBeGreaterThan(1);
		expect(lines.join(' ')).toBe('de Cordova Almeida');
		for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(100);
	});
});
