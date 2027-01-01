import type { HeritagePersonCard, HeritageTreeModel } from './types';
import { pedigreeMetrics } from './heritage-pedigree';
import { roundedPolyline } from './heritage-connectors';
import { compareBirthOrder } from './heritage-birth-order';
import { normalizeHeritageSex } from './heritage-sex';

export interface DescendantCardPos {
	person: HeritagePersonCard;
	x: number;
	y: number;
	width: number;
	height: number;
	generation: number;
	spouse: boolean;
}

export interface DescendantConnector {
	d: string;
	former?: boolean;
	circle?: { x: number; y: number };
}

export interface DescendantLayout {
	cards: DescendantCardPos[];
	connectors: DescendantConnector[];
	width: number;
	height: number;
}

interface Unit {
	person: HeritagePersonCard;
	spouses: HeritagePersonCard[];
	children: Unit[];
	generation: number;
	x: number;
	y: number;
}

const SPOUSE_GAP = 28;
const PAD = 16;

function siblingGap(generation: number): number {
	return [36, 28, 22, 16, 12][generation] ?? 10;
}

function generationGap(generation: number): number {
	return [78, 64, 52, 42, 34][generation] ?? 28;
}

function birthKey(person: HeritagePersonCard): string {
	return String(person.birthDate || person.birthYear || '9999');
}

function unitWidth(unit: Unit): number {
	const m = pedigreeMetrics(unit.generation);
	return m.width + unit.spouses.length * (SPOUSE_GAP + m.width);
}

function round(n: number): number {
	return Math.round(n * 10) / 10;
}

/** Descendants below the focused person, with spouses beside each descendant. */
export function layoutDescendants(model: HeritageTreeModel): DescendantLayout {
	const byId = new Map<string, HeritagePersonCard>();
	for (const person of model.people) {
		if (!byId.has(person.crId)) byId.set(person.crId, person);
	}
	const root = byId.get(model.rootCrId);
	if (!root) return { cards: [], connectors: [], width: 0, height: 0 };

	const childrenOf = new Map<string, HeritagePersonCard[]>();
	const addChild = (parentId: string | null | undefined, child: HeritagePersonCard) => {
		if (!parentId || parentId === child.crId || !byId.has(parentId)) return;
		const list = childrenOf.get(parentId) ?? [];
		if (!list.some(item => item.crId === child.crId)) list.push(child);
		childrenOf.set(parentId, list);
	};
	for (const person of byId.values()) {
		addChild(person.fatherCrId, person);
		addChild(person.motherCrId, person);
		for (const childId of person.childrenCrIds) {
			const child = byId.get(childId);
			if (child) addChild(person.crId, child);
		}
	}
	for (const list of childrenOf.values()) {
		list.sort((a, b) => compareBirthOrder(a, b));
	}

	const descendantIds = new Set<string>();
	const mark = (id: string, depth: number) => {
		if (descendantIds.has(id) || depth > 12) return;
		descendantIds.add(id);
		for (const child of childrenOf.get(id) ?? []) mark(child.crId, depth + 1);
	};
	mark(root.crId, 0);

	const spouseOwner = new Map<string, string>();
	const ownerOrder: string[] = [];
	const orderVisit = (id: string, depth: number) => {
		if (ownerOrder.includes(id) || depth > 12) return;
		ownerOrder.push(id);
		for (const child of childrenOf.get(id) ?? []) orderVisit(child.crId, depth + 1);
	};
	orderVisit(root.crId, 0);

	const claimedSpouse = new Set<string>();
	for (const id of ownerOrder) {
		const person = byId.get(id);
		if (!person) continue;
		const spouseIds = new Set(person.spouseCrIds);
		for (const other of byId.values()) {
			if (other.spouseCrIds.includes(id)) spouseIds.add(other.crId);
		}
		for (const spouseId of spouseIds) {
			if (!byId.has(spouseId) || spouseId === id || claimedSpouse.has(spouseId)) continue;
			if (descendantIds.has(spouseId)) {
				// A descendant spouse stays beside one partner and is not repeated in a sibling group.
				if (spouseOwner.has(spouseId)) continue;
			}
			claimedSpouse.add(spouseId);
			spouseOwner.set(spouseId, id);
		}
	}

	const placed = new Set<string>();
	const build = (person: HeritagePersonCard, generation: number): Unit => {
		placed.add(person.crId);
		const spouses: HeritagePersonCard[] = [];
		for (const spouseId of person.spouseCrIds) {
			if (spouseOwner.get(spouseId) !== person.crId) continue;
			const spouse = byId.get(spouseId);
			if (spouse) spouses.push(spouse);
		}
		for (const [spouseId, owner] of spouseOwner) {
			if (owner !== person.crId) continue;
			if (person.spouseCrIds.includes(spouseId)) continue;
			const spouse = byId.get(spouseId);
			if (spouse && !spouses.some(item => item.crId === spouseId)) spouses.push(spouse);
		}

		const unit: Unit = { person, spouses, children: [], generation, x: 0, y: 0 };
		if (generation >= 12) return unit;

		const kids: HeritagePersonCard[] = [];
		const consider = (child: HeritagePersonCard) => {
			if (!descendantIds.has(child.crId) || placed.has(child.crId)) return;
			if (spouseOwner.has(child.crId)) return;
			if (kids.some(item => item.crId === child.crId)) return;
			kids.push(child);
		};
		for (const child of childrenOf.get(person.crId) ?? []) consider(child);
		for (const spouse of spouses) {
			for (const child of childrenOf.get(spouse.crId) ?? []) consider(child);
		}
		const unionKey = (child: HeritagePersonCard): string => {
			const others = [child.fatherCrId, child.motherCrId].filter((id): id is string => !!id && id !== person.crId);
			const spouse = spouses.find(item => others.includes(item.crId));
			return spouse?.crId ?? '';
		};
		const unionOrder = new Map(spouses.map((spouse, index) => [spouse.crId, index]));
		kids.sort((a, b) => (unionOrder.get(unionKey(a)) ?? 99) - (unionOrder.get(unionKey(b)) ?? 99) || compareBirthOrder(a, b));
		for (const child of kids) {
			if (placed.has(child.crId) || spouseOwner.has(child.crId)) continue;
			unit.children.push(build(child, generation + 1));
		}
		return unit;
	};

	const tree = build(root, 0);

	let maxGen = 0;
	const walkGen = (unit: Unit) => {
		maxGen = Math.max(maxGen, unit.generation);
		unit.children.forEach(walkGen);
	};
	walkGen(tree);
	const rowY: number[] = [PAD];
	for (let gen = 0; gen < maxGen; gen++) {
		rowY[gen + 1] = rowY[gen] + pedigreeMetrics(gen).height + generationGap(gen);
	}

	const shiftTree = (node: Unit, dx: number) => {
		node.x += dx;
		node.children.forEach(child => shiftTree(child, dx));
	};

	const place = (unit: Unit, left: number): { left: number; right: number } => {
		unit.y = rowY[unit.generation];
		const uw = unitWidth(unit);
		if (unit.children.length === 0) {
			unit.x = left;
			return { left, right: left + uw };
		}
		let cursor = left;
		const spans: Array<{ left: number; right: number }> = [];
		unit.children.forEach((child, index) => {
			if (index > 0) cursor += siblingGap(child.generation);
			const span = place(child, cursor);
			spans.push(span);
			cursor = span.right;
		});
		const childrenLeft = spans[0].left;
		const childrenRight = spans[spans.length - 1].right;
		unit.x = (childrenLeft + childrenRight) / 2 - uw / 2;
		if (unit.x < childrenLeft) {
			const dx = childrenLeft - unit.x;
			unit.children.forEach(child => shiftTree(child, dx));
			unit.x = childrenLeft;
			return { left: unit.x, right: Math.max(unit.x + uw, childrenRight + dx) };
		}
		return {
			left: Math.min(unit.x, childrenLeft),
			right: Math.max(unit.x + uw, childrenRight),
		};
	};
	place(tree, PAD);

	const cards: DescendantCardPos[] = [];
	const connectors: DescendantConnector[] = [];

	const emit = (unit: Unit) => {
		const metrics = pedigreeMetrics(unit.generation);
		const personCard: DescendantCardPos = {
			person: unit.person,
			x: unit.x,
			y: unit.y,
			width: metrics.width,
			height: metrics.height,
			generation: unit.generation,
			spouse: false,
		};
		cards.push(personCard);

		const spouseCards: DescendantCardPos[] = [];
		const rank = (sex: string | undefined) => {
			const normalized = normalizeHeritageSex(sex);
			if (normalized === 'M') return 0;
			if (normalized === 'F') return 2;
			return 1;
		};
		const members = unit.spouses.length <= 1
			? [unit.person, ...unit.spouses]
				.map((person, index) => ({ person, index }))
				.sort((a, b) => rank(a.person.sex) - rank(b.person.sex) || a.index - b.index)
				.map(item => item.person)
			: [...unit.spouses.slice(0, Math.ceil(unit.spouses.length / 2)), unit.person, ...unit.spouses.slice(Math.ceil(unit.spouses.length / 2))];
		const slotOf = new Map(members.map((person, index) => [person.crId, index]));
		const slotX = (person: typeof unit.person) => unit.x + (slotOf.get(person.crId) ?? 0) * (metrics.width + SPOUSE_GAP);
		personCard.x = slotX(unit.person);
		unit.spouses.forEach((spouse, index) => {
			const x = slotX(spouse);
			const card: DescendantCardPos = {
				person: spouse,
				x,
				y: unit.y,
				width: metrics.width,
				height: metrics.height,
				generation: unit.generation,
				spouse: true,
			};
			spouseCards.push(card);
			cards.push(card);
			const linkY = unit.y + metrics.height / 2;
			const leftEdge = Math.min(personCard.x, card.x);
			const rightEdge = Math.max(personCard.x, card.x);
			const status = (unit.person.unions ?? []).find(item => item.spouseCrId === spouse.crId)?.status
				|| (spouse.unions ?? []).find(item => item.spouseCrId === unit.person.crId)?.status
				|| '';
			connectors.push({
				d: 'M ' + String(round(leftEdge + personCard.width)) + ' ' + String(round(linkY)) + ' H ' + String(round(rightEdge)),
				former: status === 'divorced' || status === 'separated' || status === 'annulled',
				circle: { x: (leftEdge + personCard.width + rightEdge) / 2, y: linkY },
			});
		});

		if (unit.children.length > 0) {
			const startY = unit.y + metrics.height;
			const childTops = unit.children.map(child => ({
				child: child.person,
				x: child.x + pedigreeMetrics(child.generation).width / 2,
				y: child.y,
			}));
			const midY = (startY + Math.min(...childTops.map(c => c.y))) / 2;
			const originFor = (child: HeritagePersonCard): number => {
				const others = [child.fatherCrId, child.motherCrId].filter((id): id is string => !!id && id !== unit.person.crId);
				const spouseCard = spouseCards.find(card => others.includes(card.person.crId));
				if (!spouseCard) return personCard.x + personCard.width / 2;
				const left = Math.min(personCard.x, spouseCard.x);
				const right = Math.max(personCard.x, spouseCard.x);
				return (left + personCard.width + right) / 2;
			};
			const grouped = new Map<number, typeof childTops>();
			for (const child of childTops) {
				const originX = originFor(child.child);
				const list = grouped.get(originX) ?? [];
				list.push(child);
				grouped.set(originX, list);
			}
			for (const [originX, group] of grouped) {
				const xs = group.map(child => child.x);
				const barLeft = Math.min(originX, ...xs);
				const barRight = Math.max(originX, ...xs);
				if (barRight - barLeft > 0.5) {
					connectors.push({ d: 'M ' + String(round(barLeft)) + ' ' + String(round(midY)) + ' H ' + String(round(barRight)) });
				}
				connectors.push({ d: 'M ' + String(round(originX)) + ' ' + String(round(startY)) + ' V ' + String(round(midY)) });
				for (const child of group) {
					connectors.push({ d: 'M ' + String(round(child.x)) + ' ' + String(round(midY)) + ' V ' + String(round(child.y)) });
				}
			}
		}
		unit.children.forEach(emit);
	};
	emit(tree);

	let minX = Infinity;
	let maxX = -Infinity;
	let maxY = 0;
	for (const card of cards) {
		minX = Math.min(minX, card.x);
		maxX = Math.max(maxX, card.x + card.width);
		maxY = Math.max(maxY, card.y + card.height);
	}
	const dx = PAD - minX;
	if (Math.abs(dx) > 0.01) {
		for (const card of cards) card.x += dx;
		for (const connector of connectors) {
			if (connector.circle) connector.circle.x += dx;
			connector.d = connector.d.replace(/([MLQHV])\s+([^MLQHV]+)/g, (_all, cmd, nums) => {
				const values = nums.trim().split(/\s+/).map(Number);
				if (cmd === 'Q') {
					return 'Q ' + String(round(values[0] + dx)) + ' ' + String(round(values[1])) + ' ' + String(round(values[2] + dx)) + ' ' + String(round(values[3]));
				}
				if (cmd === 'H') return 'H ' + String(round(values[0] + dx));
				if (cmd === 'V') return 'V ' + String(round(values[0]));
				return cmd + ' ' + String(round(values[0] + dx)) + ' ' + String(round(values[1]));
			});
		}
	}

	return {
		cards,
		connectors,
		width: maxX - minX + PAD * 2,
		height: maxY + PAD,
	};
}
