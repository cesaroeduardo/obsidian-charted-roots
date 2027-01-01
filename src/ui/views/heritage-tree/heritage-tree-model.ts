/**
 * Build a MyHeritage-style heritage tree model from FamilyGraphService data.
 */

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
	const parts = name.trim().split(/\s+/);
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
	// Great-grandparents and beyond: color by grandparent line
	// Sosa: 4=PGF, 5=PGM, 6=MGF, 7=MGM; descendants of those keep the line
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
	const isLiving = person.cr_living === true || (person.cr_living !== false && !deathYear);

	return {
		crId: person.crId,
		name: person.name,
		firstName: firstNameOf(person.name),
		sex: normalizeSex(person.sex),
		birthYear,
		deathYear,
		isLiving,
		avatarUrl: resolveAvatarUrl?.(person) ?? null,
		generation,
		sosa,
		fatherCrId: person.fatherCrId ?? null,
		motherCrId: person.motherCrId ?? null,
		spouseCrIds: [...(person.spouseCrIds ?? [])],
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
 * For family view, also include spouses of people already in the ancestor set
 * and siblings of the root when present as children of the same parents.
 */
function enrichFamilyView(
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
			// Spouses share generation but keep branch of their partner for coloring
			card.branch = person.branch;
			byId.set(spouseId, card);
			extras.push(card);
		}
	}

	return [...people, ...extras];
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
	let { people, placeholders } = collectAncestors(familyGraph, root, maxGen, resolveAvatarUrl);

	if (view === 'family') {
		people = enrichFamilyView(familyGraph, people, resolveAvatarUrl);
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

/** Format life dates for cards (pt-BR style). */
export function formatLifeLabel(card: HeritagePersonCard): string {
	if (card.birthYear && card.deathYear) {
		return `${card.birthYear} - ${card.deathYear}`;
	}
	if (card.birthYear && card.isLiving) {
		return `Nasceu: ${card.birthYear}`;
	}
	if (card.birthYear) {
		return `Nasceu: ${card.birthYear}`;
	}
	if (card.deathYear || !card.isLiving) {
		return card.sex === 'F' ? 'Falecida' : 'Falecido';
	}
	return '';
}
