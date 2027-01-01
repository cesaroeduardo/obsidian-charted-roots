/**
 * Build a MyHeritage-style heritage tree model from FamilyGraphService data.
 */

import { presumedDeceasedByAge } from './heritage-dates';
import type { FamilyGraphService, PersonNode } from '../../../core/family-graph';
import type {
	HeritagePersonCard,
	HeritagePlaceholder,
	HeritageTreeModel,
	HeritageTreeViewMode,
} from './types';

function extractYear(value: string | undefined | null): string | null {
	if (value === undefined || value === null || value === '') return null;
	const asString = String(value);
	const match = asString.match(/(\d{3,4})/);
	return match ? match[1] : null;
}

function firstNameOf(name: string): string {
	// Prefer text before a parenthetical alias: "Giovanni (João) Rodegher" → "Giovanni"
	const beforeParen = name.split('(')[0]?.trim() ?? name;
	const parts = beforeParen.trim().split(/\s+/);
	return parts[0] || name;
}

function normalizeSex(sex: string | undefined): HeritagePersonCard['sex'] {
	if (!sex) return '';
	const upper = sex.toUpperCase();
	if (upper === 'M' || upper === 'F' || upper === 'X' || upper === 'U') return upper;
	const lower = sex.toLowerCase();
	if (lower === 'male' || lower === 'masculino' || lower === 'm') return 'M';
	if (lower === 'female' || lower === 'feminino' || lower === 'f') return 'F';
	return '';
}

function branchForSosa(sosa: number): HeritagePersonCard['branch'] {
	if (sosa === 1) return 'root';
	if (sosa === 2) return 'paternal';
	if (sosa === 3) return 'maternal';
	let cursor = sosa;
	while (cursor > 7) {
		cursor = Math.floor(cursor / 2);
	}
	switch (cursor) {
		case 4: return 'paternal-gf';
		case 5: return 'paternal-gm';
		case 6: return 'maternal-gf';
		case 7: return 'maternal-gm';
		case 2: return 'paternal';
		case 3: return 'maternal';
		default: return 'root';
	}
}

function toCard(
	person: PersonNode,
	generation: number,
	sosa: number,
	resolveAvatarUrl?: (person: PersonNode) => string | null
): HeritagePersonCard {
	const birthYear = extractYear(person.birthDate);
	const deathYear = extractYear(person.deathDate);
	const isLiving = (person.cr_living === true || (person.cr_living !== false && !deathYear)) && !presumedDeceasedByAge(person.birthDate ? String(person.birthDate) : null, person.deathDate ? String(person.deathDate) : null);

	return {
		crId: person.crId,
		name: person.name,
		firstName: firstNameOf(person.name),
		sex: normalizeSex(person.sex),
		birthYear,
		deathYear,
		birthDate: person.birthDate ? String(person.birthDate) : null,
		deathDate: person.deathDate ? String(person.deathDate) : null,
		isLiving,
		avatarUrl: resolveAvatarUrl?.(person) ?? null,
		generation,
		sosa,
		fatherCrId: person.fatherCrId ?? null,
		motherCrId: person.motherCrId ?? null,
		spouseCrIds: [...(person.spouseCrIds ?? [])],
		unions: (person.spouses ?? []).map(spouse => ({ spouseCrId: spouse.personId, status: spouse.marriageStatus, start: spouse.marriageDate, end: spouse.divorceDate, type: spouse.marriageType })),
		childrenCrIds: [...(person.childrenCrIds ?? [])],
		branch: branchForSosa(sosa),
	};
}

/**
 * Collect ancestors with Sosa-Stradonitz numbering up to maxGenerations
 * (generation 0 = root, generation N = Nth ancestor generation).
 */
function collectAncestors(
	familyGraph: FamilyGraphService,
	root: PersonNode,
	maxGenerations: number,
	resolveAvatarUrl?: (person: PersonNode) => string | null
): { people: HeritagePersonCard[]; placeholders: HeritagePlaceholder[] } {
	const people: HeritagePersonCard[] = [];
	const placeholders: HeritagePlaceholder[] = [];
	const seen = new Set<string>();

	const queue: Array<{ person: PersonNode; generation: number; sosa: number }> = [
		{ person: root, generation: 0, sosa: 1 },
	];

	while (queue.length > 0) {
		const current = queue.shift()!;
		if (seen.has(current.person.crId)) continue;
		seen.add(current.person.crId);

		people.push(toCard(current.person, current.generation, current.sosa, resolveAvatarUrl));

		if (current.generation >= maxGenerations) continue;

		const fatherSosa = current.sosa * 2;
		const motherSosa = current.sosa * 2 + 1;
		const nextGen = current.generation + 1;

		if (current.person.fatherCrId) {
			const father = familyGraph.getPersonByCrId(current.person.fatherCrId);
			if (father) {
				queue.push({ person: father, generation: nextGen, sosa: fatherSosa });
			} else {
				placeholders.push({
					kind: 'father',
					childCrId: current.person.crId,
					generation: nextGen,
					sosa: fatherSosa,
					branch: branchForSosa(fatherSosa),
				});
			}
		} else if (nextGen <= maxGenerations) {
			placeholders.push({
				kind: 'father',
				childCrId: current.person.crId,
				generation: nextGen,
				sosa: fatherSosa,
				branch: branchForSosa(fatherSosa),
			});
		}

		if (current.person.motherCrId) {
			const mother = familyGraph.getPersonByCrId(current.person.motherCrId);
			if (mother) {
				queue.push({ person: mother, generation: nextGen, sosa: motherSosa });
			} else {
				placeholders.push({
					kind: 'mother',
					childCrId: current.person.crId,
					generation: nextGen,
					sosa: motherSosa,
					branch: branchForSosa(motherSosa),
				});
			}
		} else if (nextGen <= maxGenerations) {
			placeholders.push({
				kind: 'mother',
				childCrId: current.person.crId,
				generation: nextGen,
				sosa: motherSosa,
				branch: branchForSosa(motherSosa),
			});
		}
	}

	return { people, placeholders };
}

/**
 * Family view: walk the full connected kinship graph (parents, children, spouses)
 * so every linked person appears. Generation is signed distance from the root
 * (ancestors negative, descendants positive). Depth is capped by maxGenerations
 * when that value is small; at 5+ we include the entire connected component.
 */
function collectFamilyNetwork(
	familyGraph: FamilyGraphService,
	root: PersonNode,
	maxGenerations: number,
	resolveAvatarUrl?: (person: PersonNode) => string | null
): { people: HeritagePersonCard[]; placeholders: HeritagePlaceholder[] } {
	const unlimited = maxGenerations >= 5;
	const depthLimit = unlimited ? Number.POSITIVE_INFINITY : maxGenerations;

	const generationById = new Map<string, number>();
	const people: HeritagePersonCard[] = [];
	const queue: Array<{ crId: string; generation: number }> = [
		{ crId: root.crId, generation: 0 },
	];

	while (queue.length > 0) {
		const current = queue.shift()!;
		if (generationById.has(current.crId)) continue;
		const person = familyGraph.getPersonByCrId(current.crId);
		if (!person) continue;

		generationById.set(current.crId, current.generation);

		const enqueue = (crId: string | null | undefined, nextGen: number) => {
			if (!crId || generationById.has(crId)) return;
			if (Math.abs(nextGen) > depthLimit) return;
			queue.push({ crId, generation: nextGen });
		};

		// Always pull in spouses at the same generation
		for (const spouseId of person.spouseCrIds) {
			enqueue(spouseId, current.generation);
		}

		// Stop expanding parents/children beyond the depth cap
		if (Math.abs(current.generation) >= depthLimit) {
			continue;
		}

		enqueue(person.fatherCrId, current.generation - 1);
		enqueue(person.motherCrId, current.generation - 1);
		for (const parentId of person.parentCrIds ?? []) {
			enqueue(parentId, current.generation - 1);
		}
		for (const childId of person.childrenCrIds ?? []) {
			enqueue(childId, current.generation + 1);
		}
	}

	// Assign Sosa for ancestors of the root; others get synthetic ids for layout stability
	const ancestorSosa = new Map<string, number>();
	ancestorSosa.set(root.crId, 1);
	const sosaQueue: Array<{ crId: string; sosa: number }> = [{ crId: root.crId, sosa: 1 }];
	while (sosaQueue.length > 0) {
		const cur = sosaQueue.shift()!;
		const person = familyGraph.getPersonByCrId(cur.crId);
		if (!person) continue;
		if (person.fatherCrId && generationById.has(person.fatherCrId) && !ancestorSosa.has(person.fatherCrId)) {
			const sosa = cur.sosa * 2;
			ancestorSosa.set(person.fatherCrId, sosa);
			sosaQueue.push({ crId: person.fatherCrId, sosa });
		}
		if (person.motherCrId && generationById.has(person.motherCrId) && !ancestorSosa.has(person.motherCrId)) {
			const sosa = cur.sosa * 2 + 1;
			ancestorSosa.set(person.motherCrId, sosa);
			sosaQueue.push({ crId: person.motherCrId, sosa });
		}
	}

	let synthetic = 10_000;
	for (const [crId, generation] of generationById) {
		const person = familyGraph.getPersonByCrId(crId);
		if (!person) continue;
		const sosa = ancestorSosa.get(crId) ?? synthetic++;
		const card = toCard(person, generation, sosa, resolveAvatarUrl);
		if (!ancestorSosa.has(crId)) {
			card.branch = generation < 0 ? 'paternal' : generation > 0 ? 'maternal' : 'root';
			if (person.sex === 'M' || person.sex?.toLowerCase() === 'male') {
				card.branch = generation === 0 ? 'root' : 'paternal';
			} else if (person.sex === 'F' || person.sex?.toLowerCase() === 'female') {
				card.branch = generation === 0 ? 'root' : 'maternal';
			}
		}
		people.push(card);
	}

	// Placeholders only for missing parents of people at the top ancestor fringe
	const placeholders: HeritagePlaceholder[] = [];
	const minGen = Math.min(...people.map(p => p.generation), 0);
	for (const person of people) {
		if (person.generation !== minGen) continue;
		if (!person.fatherCrId || !generationById.has(person.fatherCrId)) {
			placeholders.push({
				kind: 'father',
				childCrId: person.crId,
				generation: person.generation - 1,
				sosa: (ancestorSosa.get(person.crId) ?? 1) * 2,
				branch: 'paternal',
			});
		}
		if (!person.motherCrId || !generationById.has(person.motherCrId)) {
			placeholders.push({
				kind: 'mother',
				childCrId: person.crId,
				generation: person.generation - 1,
				sosa: (ancestorSosa.get(person.crId) ?? 1) * 2 + 1,
				branch: 'maternal',
			});
		}
	}

	return { people, placeholders };
}

function enrichWithSpouses(
	familyGraph: FamilyGraphService,
	people: HeritagePersonCard[],
	resolveAvatarUrl?: (person: PersonNode) => string | null
): HeritagePersonCard[] {
	const byId = new Map(people.map(p => [p.crId, p]));
	const extras: HeritagePersonCard[] = [];

	for (const person of people) {
		for (const spouseId of person.spouseCrIds) {
			if (byId.has(spouseId)) continue;
			const spouse = familyGraph.getPersonByCrId(spouseId);
			if (!spouse) continue;
			const card = toCard(spouse, person.generation, person.sosa, resolveAvatarUrl);
			card.branch = person.branch;
			byId.set(spouseId, card);
			extras.push(card);
		}
	}

	return [...people, ...extras];
}


function collectDescendants(
	familyGraph: FamilyGraphService,
	root: PersonNode,
	resolveAvatarUrl?: (person: PersonNode) => string | null
): { people: HeritagePersonCard[]; placeholders: HeritagePlaceholder[] } {
	const all = familyGraph.getAllPeople();
	const byId = new Map(all.map(person => [person.crId, person]));
	const childrenOf = new Map<string, string[]>();
	const add = (parentId: string | undefined, childId: string) => {
		if (!parentId || parentId === childId || !byId.has(parentId) || !byId.has(childId)) return;
		const list = childrenOf.get(parentId) ?? [];
		if (!list.includes(childId)) list.push(childId);
		childrenOf.set(parentId, list);
	};
	for (const person of all) {
		add(person.fatherCrId, person.crId);
		add(person.motherCrId, person.crId);
		for (const parentId of person.parentCrIds ?? []) add(parentId, person.crId);
		for (const childId of person.childrenCrIds ?? []) add(person.crId, childId);
	}

	const people: HeritagePersonCard[] = [];
	const seen = new Set<string>();
	const queue: Array<{ person: PersonNode; generation: number }> = [{ person: root, generation: 0 }];
	for (let index = 0; index < queue.length; index++) {
		const current = queue[index];
		if (seen.has(current.person.crId) || current.generation > 12) continue;
		seen.add(current.person.crId);
		people.push(toCard(current.person, current.generation, current.generation + 1, resolveAvatarUrl));
		if (current.generation >= 12) continue;
		for (const childId of childrenOf.get(current.person.crId) ?? []) {
			const child = byId.get(childId);
			if (child && !seen.has(child.crId)) queue.push({ person: child, generation: current.generation + 1 });
		}
	}

	const included = new Set(people.map(person => person.crId));
	const extras: HeritagePersonCard[] = [];
	for (const card of people) {
		const source = byId.get(card.crId);
		if (!source) continue;
		const spouseIds = new Set(source.spouseCrIds ?? []);
		for (const other of all) {
			if (other.spouseCrIds?.includes(source.crId)) spouseIds.add(other.crId);
		}
		for (const spouseId of spouseIds) {
			if (included.has(spouseId)) continue;
			const spouse = byId.get(spouseId);
			if (!spouse) continue;
			included.add(spouseId);
			const spouseCard = toCard(spouse, card.generation, card.sosa, resolveAvatarUrl);
			spouseCard.branch = card.branch;
			extras.push(spouseCard);
		}
	}
	return { people: [...people, ...extras], placeholders: [] };
}

export function buildHeritageTreeModel(options: {
	familyGraph: FamilyGraphService;
	rootCrId: string;
	view: HeritageTreeViewMode;
	generations: number;
	resolveAvatarUrl?: (person: PersonNode) => string | null;
}): HeritageTreeModel | null {
	const { familyGraph, rootCrId, view, generations, resolveAvatarUrl } = options;
	const root = familyGraph.getPersonByCrId(rootCrId);
	if (!root) return null;

	const maxGen = Math.max(1, Math.min(generations || 5, 12));
	let people: HeritagePersonCard[];
	let placeholders: HeritagePlaceholder[];

	if (view === 'family') {
		({ people, placeholders } = collectFamilyNetwork(familyGraph, root, maxGen, resolveAvatarUrl));
	} else if (view === 'descendants') {
		({ people, placeholders } = collectDescendants(familyGraph, root, resolveAvatarUrl));
	} else {
		({ people, placeholders } = collectAncestors(familyGraph, root, maxGen, resolveAvatarUrl));
		people = enrichWithSpouses(familyGraph, people, resolveAvatarUrl);
	}

	return {
		rootCrId: root.crId,
		rootName: root.name,
		view,
		generations: maxGen,
		people,
		placeholders: view === 'fan' ? placeholders.filter(p => p.generation <= maxGen) : placeholders,
		visibleCount: people.length,
		totalPeople: familyGraph.getAllPeople().length,
	};
}

export { formatLifeLabel } from './heritage-dates';
