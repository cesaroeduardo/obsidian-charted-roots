import { describe, expect, it } from 'vitest';
import {
	fitText,
	heritageSpacingMetrics,
	layoutFamilyUnits,
	type FamilyLayoutLink,
	normalizeHeritageSpacing,
	splitPersonName,
} from '../src/ui/views/heritage-tree/heritage-layout';

describe('splitPersonName', () => {
	it('puts the given name first and the surnames after', () => {
		expect(splitPersonName('Eduardo de Cesaro Amarante')).toEqual({
			given: 'Eduardo',
			surnames: 'de Cesaro Amarante',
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
		expect(fitText('Amarante', 100, measure)).toBe('Amarante');
	});
	it('adds an ellipsis when too long', () => {
		const out = fitText('Amarante', 50, measure);
		expect(out.endsWith('…')).toBe(true);
		expect(measure(out)).toBeLessThanOrEqual(50);
	});
});

describe('family layout with direct ancestors and siblings', () => {
	it('keeps a direct-line parent within the sibling group of both families across generations', () => {
		// Root: child. Parents: father + mother. Both parents have siblings.
		// The grandfather also has siblings and another family with a half-sibling.
		const single = 208;
		const couple = 452;
		const gap = 64;
		const unit = (id: string, generation: number, order: number, width = couple) =>
			({ id, generation, order, width });
		const units = [
			unit('father-grandparents', -3, 4),
			unit('mother-grandparents', -3, 8),
			unit('father-parents', -2, 4),
			unit('father-uncle', -2, 10001, single),
			unit('mother-parents', -2, 6),
			unit('mother-aunt', -2, 10002, single),
			unit('other-parent', -2, 10003, single),
			unit('root-parents', -1, 2),
			unit('father-sister', -1, 10004, single),
			unit('half-sister', -1, 10005, single),
			unit('mother-sister', -1, 10006, single),
			unit('mother-brother', -1, 10007, single),
			unit('root', 0, 1, single),
			unit('root-brother', 0, 10008, single),
		];
		const links: FamilyLayoutLink[] = [
			{ parentId: 'father-grandparents', childId: 'father-parents' },
			{ parentId: 'father-grandparents', childId: 'father-uncle' },
			{ parentId: 'mother-grandparents', childId: 'mother-parents' },
			{ parentId: 'mother-grandparents', childId: 'mother-aunt' },
			// The father's family is listed first, as in the heritage renderer.
			{ parentId: 'father-parents', childId: 'root-parents', childSide: 'left' },
			{ parentId: 'mother-parents', childId: 'root-parents', childSide: 'right' },
			{ parentId: 'father-parents', childId: 'father-sister' },
			{ parentId: 'father-parents', childId: 'half-sister' },
			{ parentId: 'other-parent', childId: 'half-sister' },
			{ parentId: 'mother-parents', childId: 'mother-sister' },
			{ parentId: 'mother-parents', childId: 'mother-brother' },
			{ parentId: 'root-parents', childId: 'root' },
			{ parentId: 'root-parents', childId: 'root-brother' },
		];
		const result = layoutFamilyUnits(units, links, gap);
		const byId = new Map(units.map(u => [u.id, u]));
		const center = (id: string) => result.left.get(id)! + byId.get(id)!.width / 2;
		const row = (generation: number) => units
			.filter(u => u.generation === generation)
			.sort((a, b) => result.left.get(a.id)! - result.left.get(b.id)!)
			.map(u => u.id);

		expect(result.left.size).toBe(units.length);
		for (const generation of [-3, -2, -1, 0]) {
			const ids = row(generation);
			for (let i = 1; i < ids.length; i++) {
				const prev = byId.get(ids[i - 1])!;
				expect(result.left.get(ids[i])! - (result.left.get(prev.id)! + prev.width))
					.toBeGreaterThanOrEqual(gap - 0.01);
			}
		}

		const parentsRow = row(-1);
		const coupleIndex = parentsRow.indexOf('root-parents');
		const motherSiblings = ['mother-sister', 'mother-brother'].map(id => parentsRow.indexOf(id));
		const fatherSiblings = ['father-sister', 'half-sister'].map(id => parentsRow.indexOf(id));
		// The couple sits between the two sibling groups, next to both.
		expect(Math.min(...motherSiblings.map(i => Math.abs(i - coupleIndex)))).toBe(1);
		expect(Math.min(...fatherSiblings.map(i => Math.abs(i - coupleIndex)))).toBe(1);
		expect(motherSiblings.every(i => i > coupleIndex) || motherSiblings.every(i => i < coupleIndex)).toBe(true);

		const grandparentsRow = row(-2);
		expect(Math.abs(grandparentsRow.indexOf('father-parents') - grandparentsRow.indexOf('father-uncle'))).toBe(1);
		expect(Math.abs(grandparentsRow.indexOf('mother-parents') - grandparentsRow.indexOf('mother-aunt'))).toBe(1);

		const motherKids = ['root-parents', 'mother-sister', 'mother-brother'].map(center);
		const fatherKids = ['root-parents', 'father-sister', 'half-sister'].map(center);
		// Both families must be placed above the span containing their own children.
		expect(center('mother-parents')).toBeGreaterThanOrEqual(Math.min(...motherKids));
		expect(center('mother-parents')).toBeLessThanOrEqual(Math.max(...motherKids));
		expect(center('father-parents')).toBeGreaterThanOrEqual(Math.min(...fatherKids));
		expect(center('father-parents')).toBeLessThanOrEqual(Math.max(...fatherKids));
		expect(center('root-parents')).toBeCloseTo((center('root') + center('root-brother')) / 2, 5);
	});
});
