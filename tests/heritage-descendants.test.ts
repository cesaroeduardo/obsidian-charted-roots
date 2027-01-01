import { describe, expect, it } from 'vitest';
import type { FamilyGraphService, PersonNode } from '../src/core/family-graph';
import { buildHeritageTreeModel } from '../src/ui/views/heritage-tree/heritage-tree-model';
import { layoutDescendants } from '../src/ui/views/heritage-tree/heritage-descendants';

function person(id: string, extra: Partial<PersonNode> = {}): PersonNode {
	return {
		crId: id,
		name: id,
		sex: 'M',
		birthDate: '1900',
		spouseCrIds: [],
		childrenCrIds: [],
		parentCrIds: [],
		...extra,
	} as unknown as PersonNode;
}

function modelOf(people: PersonNode[], root = 'modesto') {
	const map = new Map(people.map(p => [p.crId, p]));
	const graph = {
		getPersonByCrId: (id: string) => map.get(id),
		getAllPeople: () => people,
	} as unknown as FamilyGraphService;
	const model = buildHeritageTreeModel({
		familyGraph: graph,
		rootCrId: root,
		view: 'descendants',
		generations: 5,
	});
	if (!model) throw new Error('model');
	return model;
}

describe('descendants view', () => {
	const people = [
		person('modesto', { spouseCrIds: ['elisa'], childrenCrIds: ['luiz', 'geraldo'] }),
		person('elisa', { sex: 'F', spouseCrIds: ['modesto'] }),
		person('luiz', { fatherCrId: 'modesto', motherCrId: 'elisa', spouseCrIds: ['clarinda'], childrenCrIds: ['carla'], birthDate: '1950' }),
		person('clarinda', { sex: 'F', spouseCrIds: ['luiz'] }),
		person('geraldo', { fatherCrId: 'modesto', motherCrId: 'elisa', childrenCrIds: ['primo'], birthDate: '1948' }),
		person('carla', { sex: 'F', fatherCrId: 'luiz', motherCrId: 'clarinda', childrenCrIds: ['eduardo'] }),
		person('eduardo', { fatherCrId: 'carla' }),
		person('primo', { fatherCrId: 'geraldo' }),
		person('irmao', { fatherCrId: 'ninguem' }),
	];

	it('collects every descendant and the spouses beside them', () => {
		const model = modelOf(people);
		const ids = model.people.map(p => p.crId).sort();
		expect(ids).toEqual(['carla', 'clarinda', 'eduardo', 'elisa', 'geraldo', 'luiz', 'modesto', 'primo']);
		expect(model.people.find(p => p.crId === 'eduardo')?.generation).toBe(3);
		expect(model.people.some(p => p.crId === 'irmao')).toBe(false);
	});

	it('places descendants below the root and spouses to the side', () => {
		const layout = layoutDescendants(modelOf(people));
		const card = (id: string) => layout.cards.find(c => c.person.crId === id)!;
		expect(card('luiz').y).toBeGreaterThan(card('modesto').y);
		expect(card('carla').y).toBeGreaterThan(card('luiz').y);
		expect(card('eduardo').y).toBeGreaterThan(card('carla').y);
		expect(card('elisa').spouse).toBe(true);
		expect(card('elisa').y).toBe(card('modesto').y);
		expect(card('elisa').x).toBeGreaterThan(card('modesto').x + card('modesto').width);
		expect(card('clarinda').x).toBeGreaterThan(card('luiz').x);
		expect(layout.cards.filter(c => c.person.crId === 'luiz')).toHaveLength(1);
	});

	it('draws orthogonal connectors and keeps cards from overlapping', () => {
		const layout = layoutDescendants(modelOf(people));
		expect(layout.connectors.length).toBeGreaterThan(2);
		for (const connector of layout.connectors) {
			expect(connector.d.length).toBeGreaterThan(0);
		}
		for (let i = 0; i < layout.cards.length; i++) {
			for (let j = i + 1; j < layout.cards.length; j++) {
				const a = layout.cards[i];
				const b = layout.cards[j];
				const overlap = a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5
					&& a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
				expect(overlap).toBe(false);
			}
		}
	});

	it('compacts cards as generations descend', () => {
		const layout = layoutDescendants(modelOf(people));
		const card = (id: string) => layout.cards.find(c => c.person.crId === id)!;
		expect(card('modesto').width).toBeGreaterThan(card('luiz').width);
		expect(card('luiz').height).toBeGreaterThan(card('eduardo').height);
	});
});
