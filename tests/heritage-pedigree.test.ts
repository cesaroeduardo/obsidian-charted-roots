import { describe, expect, it } from 'vitest';
import type { FamilyGraphService, PersonNode } from '../src/core/family-graph';
import { buildHeritageTreeModel } from '../src/ui/views/heritage-tree/heritage-tree-model';
import { layoutPedigree, pedigreeVerticalGap } from '../src/ui/views/heritage-tree/heritage-pedigree';
import { formatPedigreeDates } from '../src/ui/views/heritage-tree/heritage-dates';

function fixture(missing = new Set<number>(), count = 31) {
	const people: PersonNode[] = [];
	for (let s = 1; s <= count; s++) {
		if (missing.has(s)) continue;
		const parent = (n: number) => n <= count && !missing.has(n) ? 'p' + String(n) : undefined;
		people.push({
			crId: 'p' + String(s),
			name: 'Pessoa ' + String(s),
			sex: s % 2 === 0 ? 'M' : 'F',
			birthDate: '1920-02-03',
			deathDate: '1980-04-05',
			fatherCrId: parent(s * 2),
			motherCrId: parent(s * 2 + 1),
			spouseCrIds: s === 1 ? ['spouse'] : [],
			childrenCrIds: [],
		} as unknown as PersonNode);
	}
	people.push({
		crId: 'spouse', name: 'Cônjuge', sex: 'F', spouseCrIds: ['p1'], childrenCrIds: [],
	} as unknown as PersonNode);
	const map = new Map(people.map(p => [p.crId, p]));
	const graph = {
		getPersonByCrId: (id: string) => map.get(id),
		getAllPeople: () => people,
	} as unknown as FamilyGraphService;
	const model = buildHeritageTreeModel({ familyGraph: graph, rootCrId: 'p1', view: 'pedigree', generations: 4 });
	if (!model) throw new Error('model');
	return model;
}

describe('pedigree layout', () => {
	it('keeps the root and ancestors instead of replacing them with spouses', () => {
		const layout = layoutPedigree(fixture());
		expect(layout.nodes).toHaveLength(31);
		expect(layout.nodes.find(n => n.sosa === 1)?.person.crId).toBe('p1');
		expect(layout.nodes.some(n => n.person.crId === 'spouse')).toBe(false);
		expect(layout.lastGeneration).toBe(4);
	});

	it('places fathers above mothers and parents to the right without overlapping cards', () => {
		const layout = layoutPedigree(fixture());
		const nodes = new Map(layout.nodes.map(n => [n.sosa, n]));
		for (const child of layout.nodes) {
			const father = nodes.get(child.sosa * 2);
			const mother = nodes.get(child.sosa * 2 + 1);
			if (!father || !mother) continue;
			const cy = child.y + child.height / 2;
			const fy = father.y + father.height / 2;
			const my = mother.y + mother.height / 2;
			expect(father.x).toBeGreaterThan(child.x + child.width);
			expect(mother.x).toBe(father.x);
			expect(fy).toBeLessThan(cy);
			expect(my).toBeGreaterThan(cy);
			expect(cy).toBe((fy + my) / 2);
		}
		for (let i = 0; i < layout.nodes.length; i++) {
			for (let j = i + 1; j < layout.nodes.length; j++) {
				const a = layout.nodes[i], b = layout.nodes[j];
				const overlap = a.x < b.x + b.width && b.x < a.x + a.width
					&& a.y < b.y + b.height && b.y < a.y + a.height;
				expect(overlap).toBe(false);
			}
		}
	});

	it('draws one orthogonal bracket per family at the vertical center of the cards', () => {
		const layout = layoutPedigree(fixture());
		expect(layout.connectors).toHaveLength(15);
		const child = layout.nodes.find(n => n.sosa === 1)!;
		const father = layout.nodes.find(n => n.sosa === 2)!;
		const mother = layout.nodes.find(n => n.sosa === 3)!;
		const c = layout.connectors.find(c => c.sosa === 1)!;
		expect(c.d.startsWith('M ' + String(child.x + child.width) + ' ' + String(child.y + child.height / 2) + ' H ')).toBe(true);
		expect(c.d).toContain(String(father.y + father.height / 2) + ' H ' + String(father.x));
		expect(c.d).toContain(String(mother.y + mother.height / 2) + ' H ' + String(mother.x));
		expect(c.d).not.toMatch(/[CQSA]/);
	});

	it('handles a single known parent and a root without ancestors', () => {
		const single = layoutPedigree(fixture(new Set([2, 4, 5])));
		expect(single.nodes.some(n => n.sosa === 2)).toBe(false);
		expect(single.nodes.find(n => n.sosa === 3)?.lineage).toBe('maternal');
		const root = single.nodes.find(n => n.sosa === 1)!;
		const mother = single.nodes.find(n => n.sosa === 3)!;
		expect(mother.y).toBeGreaterThan(root.y);
		const alone = layoutPedigree(fixture(new Set(), 1));
		expect(alone.nodes).toHaveLength(1);
		expect(alone.connectors).toHaveLength(0);
	});

	it('reduces card sizes, spacing and date details across generations', () => {
		const layout = layoutPedigree(fixture());
		const card = (s: number) => layout.nodes.find(n => n.sosa === s)!;
		expect(card(1).width).toBeGreaterThan(card(2).width);
		expect(card(4).height).toBeGreaterThan(card(8).height);
		expect(card(8).height).toBeGreaterThan(card(16).height);
		for (let g = 1; g < 4; g++) expect(pedigreeVerticalGap(g)).toBeGreaterThan(pedigreeVerticalGap(g + 1));
		expect(card(2).lineage).toBe('paternal');
		expect(card(7).lineage).toBe('maternal');
		const p = card(1).person;
		expect(formatPedigreeDates(p, 0)).toEqual(['Nasceu: 03/02/1920']);
		expect(formatPedigreeDates(p, 1)).toEqual(['03/02/1920', '† 05/04/1980']);
		expect(formatPedigreeDates(p, 2)).toEqual(['03/02/1920', '† 05/04/1980']);
		expect(formatPedigreeDates(p, 3)).toEqual(['1920 - 1980']);
		expect(formatPedigreeDates(p, 4)).toEqual([]);
	});
});
