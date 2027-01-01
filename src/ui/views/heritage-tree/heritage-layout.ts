/**
 * Heritage tree layout constants and pure layout helpers.
 *
 * Spacing presets drive CSS custom properties (see styles/heritage-tree.css)
 * and the fan chart geometry. The family view positions couple units with
 * `layoutFamilyUnits`, which centers every parent unit over its children.
 */

export type HeritageSpacing = 'compact' | 'comfortable' | 'spacious';

export interface HeritageSpacingMetrics {
	/** Fixed card width (px). */
	cardWidth: number;
	/** Avatar diameter (px). */
	avatarSize: number;
	/** Gap between the two partners of a couple, where the union marker sits (px). */
	coupleGap: number;
	/** Horizontal gap between neighboring units (siblings, couples, branches) (px). */
	unitGap: number;
	/** Vertical gap between generation rows in the family view (px). */
	generationGap: number;
	/** Horizontal gap between pedigree columns (px). */
	pedigreeColumnGap: number;
	/** Vertical gap between pedigree slots (px). */
	pedigreeRowGap: number;
	/** Radial thickness of one fan ring (px). */
	fanRingWidth: number;
}

export const DEFAULT_HERITAGE_SPACING: HeritageSpacing = 'comfortable';

/**
 * Previous values (before the spacing pass), for reference:
 * card min 156 / max 240, avatar 40, couple gap 8 (+20 link), row gap 28,
 * generation gap 56, pedigree column gap 36, pedigree slot gap 18,
 * fan 760px wide with ring = 304 / generations.
 */
export const HERITAGE_SPACING_PRESETS: Record<HeritageSpacing, HeritageSpacingMetrics> = {
	compact: {
		cardWidth: 184,
		avatarSize: 44,
		coupleGap: 24,
		unitGap: 36,
		generationGap: 80,
		pedigreeColumnGap: 52,
		pedigreeRowGap: 24,
		fanRingWidth: 120,
	},
	comfortable: {
		cardWidth: 208,
		avatarSize: 52,
		coupleGap: 36,
		unitGap: 64,
		generationGap: 120,
		pedigreeColumnGap: 84,
		pedigreeRowGap: 40,
		fanRingWidth: 170,
	},
	spacious: {
		cardWidth: 228,
		avatarSize: 56,
		coupleGap: 48,
		unitGap: 96,
		generationGap: 160,
		pedigreeColumnGap: 116,
		pedigreeRowGap: 56,
		fanRingWidth: 210,
	},
};

export function normalizeHeritageSpacing(value: unknown): HeritageSpacing {
	return value === 'compact' || value === 'spacious' || value === 'comfortable'
		? value
		: DEFAULT_HERITAGE_SPACING;
}

export function heritageSpacingMetrics(spacing: unknown): HeritageSpacingMetrics {
	return HERITAGE_SPACING_PRESETS[normalizeHeritageSpacing(spacing)];
}

/** CSS custom properties for a spacing preset. */
export function heritageSpacingCssVars(spacing: unknown): Record<string, string> {
	const m = heritageSpacingMetrics(spacing);
	return {
		'--cr-ht-card-width': `${m.cardWidth}px`,
		'--cr-ht-avatar-size': `${m.avatarSize}px`,
		'--cr-ht-couple-gap': `${m.coupleGap}px`,
		'--cr-ht-unit-gap': `${m.unitGap}px`,
		'--cr-ht-generation-gap': `${m.generationGap}px`,
		'--cr-ht-pedigree-col-gap': `${m.pedigreeColumnGap}px`,
		'--cr-ht-pedigree-row-gap': `${m.pedigreeRowGap}px`,
	};
}

/**
 * Split a full name into the given name (first token) and the surnames (rest).
 * "Eduardo de Cesaro Amarante" -> { given: "Eduardo", surnames: "de Cesaro Amarante" }.
 */
export function splitPersonName(name: string): { given: string; surnames: string } {
	const clean = (name ?? '').trim().replace(/\s+/g, ' ');
	if (!clean) return { given: '', surnames: '' };
	const space = clean.indexOf(' ');
	if (space < 0) return { given: clean, surnames: '' };
	return { given: clean.slice(0, space), surnames: clean.slice(space + 1) };
}

export interface FamilyLayoutUnit {
	id: string;
	generation: number;
	width: number;
	/** Sort key used to order units that share no parent (lower first). */
	order: number;
}

export interface FamilyLayoutLink {
	parentId: string;
	childId: string;
	/** Side of a child couple occupied by the person descended from this parent. */
	childSide?: 'left' | 'right';
}

export interface FamilyLayoutResult {
	/** Left offset of each unit, relative to the layout origin. */
	left: Map<string, number>;
	width: number;
}

/**
 * Position family units so that:
 * - units never overlap, keeping at least `gap` between neighbors in a row;
 * - every parent unit is placed above its own children;
 * - a couple whose partners come from two families sits between both sets of siblings.
 *
 * `links` connect a unit in generation g to a unit in generation g + 1.
 */
export function layoutFamilyUnits(
	units: FamilyLayoutUnit[],
	links: FamilyLayoutLink[],
	gap: number
): FamilyLayoutResult {
	const byId = new Map(units.map(u => [u.id, u]));
	const inputIndex = new Map(units.map((u, i) => [u.id, i]));
	const parentsOf = new Map<string, string[]>();
	const childrenOf = new Map<string, string[]>();
	const sideOf = new Map<string, 'left' | 'right'>();
	const valid: FamilyLayoutLink[] = [];
	const seenLinks = new Set<string>();

	for (const link of links) {
		const parent = byId.get(link.parentId);
		const child = byId.get(link.childId);
		if (!parent || !child || parent.id === child.id) continue;
		if (child.generation !== parent.generation + 1) continue;
		const key = parent.id + '>' + child.id;
		if (seenLinks.has(key)) continue;
		seenLinks.add(key);
		valid.push(link);
		if (link.childSide) sideOf.set(key, link.childSide);
		if (!parentsOf.has(child.id)) parentsOf.set(child.id, []);
		if (!childrenOf.has(parent.id)) childrenOf.set(parent.id, []);
		parentsOf.get(child.id)!.push(parent.id);
		childrenOf.get(parent.id)!.push(child.id);
	}

	// Keep every pair of families that share a child together, and propagate
	// that grouping upward so the ancestors of both families stay adjacent.
	const uf = new Map(units.map(u => [u.id, u.id]));
	const find = (id: string): string => {
		let root = id;
		while (uf.get(root) !== root) root = uf.get(root)!;
		let cur = id;
		while (cur !== root) {
			const next = uf.get(cur)!;
			uf.set(cur, root);
			cur = next;
		}
		return root;
	};
	const union = (a: string, b: string): boolean => {
		if (byId.get(a)!.generation !== byId.get(b)!.generation) return false;
		const ra = find(a);
		const rb = find(b);
		if (ra === rb) return false;
		uf.set(rb, ra);
		return true;
	};
	for (const ps of parentsOf.values()) for (const p of ps.slice(1)) union(ps[0], p);
	for (const cs of childrenOf.values()) for (const c of cs.slice(1)) union(cs[0], c);

	const generations = [...new Set(units.map(u => u.generation))].sort((a, b) => a - b);
	const baseCompare = (a: string, b: string): number =>
		byId.get(a)!.order - byId.get(b)!.order || inputIndex.get(a)! - inputIndex.get(b)!;
	const collectGroups = (): Map<string, string[]> => {
		const groups = new Map<string, string[]>();
		for (const u of units) {
			const id = find(u.id);
			if (!groups.has(id)) groups.set(id, []);
			groups.get(id)!.push(u.id);
		}
		return groups;
	};
	for (const gen of [...generations].reverse()) {
		for (const members of collectGroups().values()) {
			if (byId.get(members[0])!.generation !== gen) continue;
			const ps = members.flatMap(m => parentsOf.get(m) ?? []);
			for (const p of ps.slice(1)) union(ps[0], p);
		}
	}

	const groups = collectGroups();
	const parentGroup = new Map<string, string>();
	const childGroups = new Map<string, string[]>();
	for (const [gid, members] of groups) {
		for (const m of members) {
			for (const p of parentsOf.get(m) ?? []) {
				const pg = find(p);
				if (!parentGroup.has(gid)) {
					parentGroup.set(gid, pg);
					if (!childGroups.has(pg)) childGroups.set(pg, []);
					childGroups.get(pg)!.push(gid);
				}
			}
		}
	}

	// Co-parent relationships: both families of a married couple, or the other
	// parent of half-siblings. Directions follow the left/right cards of the child.
	const coParents = new Map<string, Set<string>>();
	const before = new Map<string, Set<string>>();
	const addTo = (map: Map<string, Set<string>>, a: string, b: string) => {
		if (!map.has(a)) map.set(a, new Set());
		map.get(a)!.add(b);
	};
	for (const [child, ps] of parentsOf) {
		for (let i = 0; i < ps.length; i++) {
			for (let j = i + 1; j < ps.length; j++) {
				const a = ps[i];
				const b = ps[j];
				addTo(coParents, a, b);
				addTo(coParents, b, a);
				const sa = sideOf.get(a + '>' + child);
				const sb = sideOf.get(b + '>' + child);
				if (sa === 'left' && sb === 'right') addTo(before, a, b);
				if (sa === 'right' && sb === 'left') addTo(before, b, a);
			}
		}
	}

	const ordered = new Map<string, string[]>();
	const orderGroup = (gid: string, scores?: Map<string, number>): string[] => {
		const members = [...groups.get(gid)!];
		const cmp = (a: string, b: string): number => {
			const sa = scores?.get(a);
			const sb = scores?.get(b);
			if (sa !== undefined && sb !== undefined && sa !== sb) return sa - sb;
			if (sa !== undefined && sb === undefined) return -1;
			if (sa === undefined && sb !== undefined) return 1;
			return baseCompare(a, b);
		};
		members.sort(cmp);
		if (scores && members.some(m => scores.has(m))) {
			// Preserve the sibling groups inherited from the generation above.
			const result = members.filter(m => scores.has(m));
			const pending = members.filter(m => !scores.has(m));
			while (pending.length > 0) {
				let progressed = false;
				for (let i = 0; i < pending.length; i++) {
					const id = pending[i];
					const neighbors = [...(coParents.get(id) ?? [])].filter(n => result.includes(n));
					if (neighbors.length === 0) continue;
					const anchor = neighbors[0];
					let at = result.indexOf(anchor);
					const placeLeft = before.get(id)?.has(anchor) ?? false;
					const placeRight = before.get(anchor)?.has(id) ?? false;
					if (placeLeft) {
						result.splice(at, 0, id);
					} else if (placeRight) {
						result.splice(at + 1, 0, id);
					} else {
						// Put an additional parent on the outer side of the shared family.
						const anchorIndex = result.indexOf(anchor);
						const othersRight = [...(before.get(anchor) ?? [])].some(n => result.includes(n));
						const othersLeft = result.some(n => before.get(n)?.has(anchor));
						if (othersRight && !othersLeft) {
							at = anchorIndex;
						} else if (othersLeft && !othersRight) {
							at = anchorIndex + 1;
						} else {
							at = anchorIndex === 0 ? 0 : anchorIndex + 1;
						}
						result.splice(at, 0, id);
					}
					pending.splice(i, 1);
					progressed = true;
					break;
				}
				if (!progressed) {
					result.push(...pending);
					break;
				}
			}
			return result;
		}

		const rank = new Map(members.map((m, i) => [m, i]));
		const inGroup = new Set(members);
		const visited = new Set<string>();
		const result: string[] = [];

		for (const seed of members) {
			if (visited.has(seed)) continue;
			const component: string[] = [];
			const stack = [seed];
			visited.add(seed);
			while (stack.length) {
				const cur = stack.pop()!;
				component.push(cur);
				for (const n of coParents.get(cur) ?? []) {
					if (inGroup.has(n) && !visited.has(n)) {
						visited.add(n);
						stack.push(n);
					}
				}
			}
			component.sort(cmp);
			if (component.length === 1) {
				result.push(component[0]);
				continue;
			}

			const mustPrecede = (a: string, b: string) => before.get(a)?.has(b) ?? false;
			const starts = component.filter(c => !component.some(o => mustPrecede(o, c)));
			const start = starts[0] ?? component[0];
			const list = [start];
			const used = new Set([start]);

			while (list.length < component.length) {
				let chosen: { from: string; next: string; priority: number } | null = null;
				for (const from of list) {
					for (const next of coParents.get(from) ?? []) {
						if (!inGroup.has(next) || used.has(next)) continue;
						// Prefer extending an end of the sequence and respecting direction.
						let priority = rank.get(next)! / Math.max(1, rank.size);
						const atStart = list[0] === from;
						const atEnd = list[list.length - 1] === from;
						if (mustPrecede(next, from)) priority += atStart ? 0 : 4;
						else if (mustPrecede(from, next)) priority += atEnd ? 0 : 4;
						else priority += atStart || atEnd ? 1 : 5;
						if (!chosen || priority < chosen.priority) chosen = { from, next, priority };
					}
				}
				if (!chosen) break;
				const pick: { from: string; next: string; priority: number } = chosen;
				const idx = list.indexOf(pick.from);
				if (mustPrecede(pick.next, pick.from)) {
					list.splice(idx, 0, pick.next);
				} else if (mustPrecede(pick.from, pick.next)) {
					list.splice(idx + 1, 0, pick.next);
				} else {
					// Other parents of half-siblings: use the side away from the other family.
					const hasRightConstraint = [...(before.get(pick.from) ?? [])].length > 0;
					const hasLeftConstraint = [...before.entries()].some(([a, bs]) => bs.has(pick.from) && a !== pick.next);
					if (hasRightConstraint && !hasLeftConstraint) list.splice(idx, 0, pick.next);
					else if (hasLeftConstraint && !hasRightConstraint) list.splice(idx + 1, 0, pick.next);
					else if (idx === 0 && list.length > 1) list.splice(0, 0, pick.next);
					else list.splice(idx + 1, 0, pick.next);
				}
				used.add(pick.next);
			}
			// If this group inherited an order from its ancestors, preserve that order
			// for those units unless the couple orientation requires otherwise.
			result.push(...list);
		}
		return result;
	};

	const childScores = (gid: string): Map<string, number> => {
		const ps = ordered.get(gid)!;
		const index = new Map(ps.map((p, i) => [p, i]));
		const scores = new Map<string, number>();
		for (const p of ps) {
			for (const c of childrenOf.get(p) ?? []) {
				if (scores.has(c)) continue;
				const own = (parentsOf.get(c) ?? []).filter(x => index.has(x));
				const ids = own.map(x => index.get(x)!);
				if (ids.length > 1) {
					scores.set(c, ids.reduce((a, b) => a + b, 0) / ids.length);
				} else {
					const i = ids[0];
					// Put exclusive siblings on the outer side of a shared child.
					let leftBridges = 0;
					let rightBridges = 0;
					for (const sibling of childrenOf.get(own[0]) ?? []) {
						for (const other of parentsOf.get(sibling) ?? []) {
							const j = index.get(other);
							if (j === undefined || j === i) continue;
							if (j < i) leftBridges++;
							if (j > i) rightBridges++;
						}
					}
					if (rightBridges > 0 && leftBridges === 0) scores.set(c, i - 0.25);
					else if (leftBridges > 0 && rightBridges === 0) scores.set(c, i + 0.25);
					else scores.set(c, i);
				}
			}
		}
		return scores;
	};

	// Order each group from the top down.
	const scoresByGroup = new Map<string, Map<string, number>>();
	for (const gen of generations) {
		for (const [gid, members] of groups) {
			if (byId.get(members[0])!.generation !== gen) continue;
			const pg = parentGroup.get(gid);
			let scores: Map<string, number> | undefined;
			if (pg !== undefined) {
				if (!scoresByGroup.has(pg)) scoresByGroup.set(pg, childScores(pg));
				scores = scoresByGroup.get(pg);
			}
			ordered.set(gid, orderGroup(gid, scores));
		}
	}
	for (const [gid, list] of childGroups) {
		if (!scoresByGroup.has(gid)) scoresByGroup.set(gid, childScores(gid));
		const scores = scoresByGroup.get(gid)!;
		const value = (g: string) => {
			const vals = ordered.get(g)!.map(m => scores.get(m)).filter((v): v is number => v !== undefined);
			return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
		};
		list.sort((a, b) => value(a) - value(b) || baseCompare(ordered.get(a)![0], ordered.get(b)![0]));
	}

	interface Placement {
		pos: Map<string, number>;
	}
	const ranges = (p: Placement): Map<number, { min: number; max: number }> => {
		const r = new Map<number, { min: number; max: number }>();
		for (const [id, x] of p.pos) {
			const u = byId.get(id)!;
			const cur = r.get(u.generation);
			if (!cur) r.set(u.generation, { min: x, max: x + u.width });
			else {
				cur.min = Math.min(cur.min, x);
				cur.max = Math.max(cur.max, x + u.width);
			}
		}
		return r;
	};
	const merge = (target: Placement, targetRanges: Map<number, { min: number; max: number }>, src: Placement): void => {
		const sr = ranges(src);
		let shift = target.pos.size === 0 ? 0 : -Infinity;
		if (target.pos.size > 0) {
			for (const [gen, r] of sr) {
				const t = targetRanges.get(gen);
				if (t) shift = Math.max(shift, t.max + gap - r.min);
			}
			if (!Number.isFinite(shift)) {
				let max = -Infinity;
				let min = Infinity;
				for (const t of targetRanges.values()) max = Math.max(max, t.max);
				for (const r of sr.values()) min = Math.min(min, r.min);
				shift = max + gap - min;
			}
		}
		for (const [id, x] of src.pos) target.pos.set(id, x + shift);
		for (const [gen, r] of sr) {
			const min = r.min + shift;
			const max = r.max + shift;
			const t = targetRanges.get(gen);
			if (!t) targetRanges.set(gen, { min, max });
			else {
				t.min = Math.min(t.min, min);
				t.max = Math.max(t.max, max);
			}
		}
	};

	/** Place an ordered row as close as possible to desired positions without overlap. */
	const resolveRow = (ids: string[], desired: Array<number | null>): number[] => {
		const offsets: number[] = [];
		for (let i = 0; i < ids.length; i++) {
			offsets.push(i === 0 ? 0 : offsets[i - 1] + byId.get(ids[i - 1])!.width + gap);
		}
		const values = desired.map((d, i) => d === null ? null : d - offsets[i]);
		if (values.every(v => v === null)) return [...offsets];

		interface Block { sum: number; weight: number; count: number; }
		const blocks: Block[] = [];
		for (let i = 0; i < ids.length; i++) {
			const weight = values[i] === null ? 0.01 : 1;
			let value = values[i];
			if (value === null) {
				let nearest: number | null = null;
				for (let d = 1; d < ids.length && nearest === null; d++) {
					if (i - d >= 0 && values[i - d] !== null) nearest = values[i - d];
					else if (i + d < ids.length && values[i + d] !== null) nearest = values[i + d];
				}
				value = nearest ?? 0;
			}
			blocks.push({ sum: value * weight, weight, count: 1 });
			while (blocks.length > 1) {
				const b = blocks[blocks.length - 1];
				const a = blocks[blocks.length - 2];
				if (a.sum / a.weight <= b.sum / b.weight) break;
				a.sum += b.sum;
				a.weight += b.weight;
				a.count += b.count;
				blocks.pop();
			}
		}
		const out: number[] = [];
		for (const b of blocks) {
			for (let k = 0; k < b.count; k++) {
				const i = out.length;
				out.push(b.sum / b.weight + offsets[i]);
			}
		}
		return out;
	};

	const placedGroups = new Set<string>();
	const placeGroup = (gid: string): Placement => {
		placedGroups.add(gid);
		const result: Placement = { pos: new Map() };
		const rr = new Map<number, { min: number; max: number }>();
		for (const cg of childGroups.get(gid) ?? []) {
			if (!placedGroups.has(cg)) merge(result, rr, placeGroup(cg));
		}
		const members = ordered.get(gid)!;
		const desired = members.map(id => {
			const kids = (childrenOf.get(id) ?? []).filter(c => result.pos.has(c));
			if (kids.length === 0) return null;
			let minCenter = Infinity;
			let maxCenter = -Infinity;
			for (const c of kids) {
				const center = result.pos.get(c)! + byId.get(c)!.width / 2;
				minCenter = Math.min(minCenter, center);
				maxCenter = Math.max(maxCenter, center);
			}
			return (minCenter + maxCenter) / 2 - byId.get(id)!.width / 2;
		});
		const xs = resolveRow(members, desired);
		members.forEach((id, i) => result.pos.set(id, xs[i]));
		return result;
	};

	const all: Placement = { pos: new Map() };
	const allRanges = new Map<number, { min: number; max: number }>();
	const roots = [...groups.keys()].filter(g => !parentGroup.has(g));
	roots.sort((a, b) => {
		const ga = byId.get(groups.get(a)![0])!.generation;
		const gb = byId.get(groups.get(b)![0])!.generation;
		if (ga !== gb) return ga - gb;
		const oa = Math.min(...groups.get(a)!.map(id => byId.get(id)!.order));
		const ob = Math.min(...groups.get(b)!.map(id => byId.get(id)!.order));
		return oa - ob || inputIndex.get(groups.get(a)![0])! - inputIndex.get(groups.get(b)![0])!;
	});
	// Unrelated branches: separate them on shared rows, while allowing compact placement.
	const mergeRoot = (src: Placement): void => {
		if (all.pos.size === 0) {
			merge(all, allRanges, src);
			return;
		}
		const sr = ranges(src);
		let shift = -Infinity;
		for (const [gen, r] of sr) {
			const t = allRanges.get(gen);
			if (t) shift = Math.max(shift, t.max + gap - r.min);
		}
		if (!Number.isFinite(shift)) shift = 0;
		for (const [id, x] of src.pos) all.pos.set(id, x + shift);
		for (const [gen, r] of sr) {
			const min = r.min + shift;
			const max = r.max + shift;
			const t = allRanges.get(gen);
			if (!t) allRanges.set(gen, { min, max });
			else {
				t.min = Math.min(t.min, min);
				t.max = Math.max(t.max, max);
			}
		}
	};
	for (const g of roots) mergeRoot(placeGroup(g));
	for (const g of groups.keys()) if (!placedGroups.has(g)) mergeRoot(placeGroup(g));

	const left = all.pos;
	let minLeft = Infinity;
	let maxRight = -Infinity;
	for (const u of units) {
		const x = left.get(u.id) ?? 0;
		minLeft = Math.min(minLeft, x);
		maxRight = Math.max(maxRight, x + u.width);
	}
	if (!Number.isFinite(minLeft)) return { left, width: 0 };
	if (minLeft !== 0) {
		for (const [id, x] of left) left.set(id, x - minLeft);
		maxRight -= minLeft;
	}
	return { left, width: maxRight };
}

/**
 * Truncate `text` with an ellipsis so it fits `maxWidth`, using `measure`.
 */
export function fitText(text: string, maxWidth: number, measure: (s: string) => number): string {
	if (!text || measure(text) <= maxWidth) return text;
	let lo = 0;
	let hi = text.length;
	while (lo < hi) {
		const mid = Math.ceil((lo + hi) / 2);
		if (measure(text.slice(0, mid).trimEnd() + '…') <= maxWidth) lo = mid;
		else hi = mid - 1;
	}
	return lo <= 0 ? '…' : text.slice(0, lo).trimEnd() + '…';
}
