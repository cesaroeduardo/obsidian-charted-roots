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

function modelOf(people: PersonNode[], root = 'marcelo') {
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
		person('marcelo', { spouseCrIds: ['ester'], childrenCrIds: ['leonardo', 'gregorio'] }),
		person('ester', { sex: 'F', spouseCrIds: ['marcelo'] }),
		person('leonardo', { fatherCrId: 'marcelo', motherCrId: 'ester', spouseCrIds: ['corina'], childrenCrIds: ['celina'], birthDate: '1950' }),
		person('corina', { sex: 'F', spouseCrIds: ['leonardo'] }),
		person('gregorio', { fatherCrId: 'marcelo', motherCrId: 'ester', childrenCrIds: ['primo'], birthDate: '1948' }),
		person('celina', { sex: 'F', fatherCrId: 'leonardo', motherCrId: 'corina', childrenCrIds: ['ernesto'] }),
		person('ernesto', { fatherCrId: 'celina' }),
		person('primo', { fatherCrId: 'gregorio' }),
		person('irmao', { fatherCrId: 'ninguem' }),
	];

	it('collects every descendant and the spouses beside them', () => {
		const model = modelOf(people);
		const ids = model.people.map(p => p.crId).sort();
		expect(ids).toEqual(['celina', 'corina', 'ernesto', 'ester', 'gregorio', 'leonardo', 'marcelo', 'primo']);
		expect(model.people.find(p => p.crId === 'ernesto')?.generation).toBe(3);
		expect(model.people.some(p => p.crId === 'irmao')).toBe(false);
	});

	it('places descendants below the root and spouses to the side', () => {
		const layout = layoutDescendants(modelOf(people));
		const card = (id: string) => layout.cards.find(c => c.person.crId === id)!;
		expect(card('leonardo').y).toBeGreaterThan(card('marcelo').y);
		expect(card('celina').y).toBeGreaterThan(card('leonardo').y);
		expect(card('ernesto').y).toBeGreaterThan(card('celina').y);
		expect(card('ester').spouse).toBe(true);
		expect(card('ester').y).toBe(card('marcelo').y);
		expect(card('ester').x).toBeGreaterThan(card('marcelo').x + card('marcelo').width);
		expect(card('corina').x).toBeGreaterThan(card('leonardo').x);
		expect(layout.cards.filter(c => c.person.crId === 'leonardo')).toHaveLength(1);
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
		expect(card('marcelo').width).toBeGreaterThan(card('leonardo').width);
		expect(card('leonardo').height).toBeGreaterThan(card('ernesto').height);
	});
});
