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
 * "Ernesto de Cordova Almeida" -> { given: "Ernesto", surnames: "de Cordova Almeida" }.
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
}

export interface FamilyLayoutResult {
	/** Left offset of each unit, relative to the layout origin. */
	left: Map<string, number>;
	width: number;
}

/**
 * Position family units so that:
 * - units never overlap, keeping at least `gap` between neighbors in a row;
 * - each parent unit is centered over the span of its children;
 * - children are grouped under their parent, keeping branches together.
 *
 * `links` connect a unit in generation g to a unit in generation g + 1.
 * A child linked to several parents is attached to the first one.
 */
export function layoutFamilyUnits(
	units: FamilyLayoutUnit[],
	links: FamilyLayoutLink[],
	gap: number
): FamilyLayoutResult {
	const byId = new Map(units.map(u => [u.id, u]));
	const parentOf = new Map<string, string>();
	const childrenOf = new Map<string, string[]>();

	for (const link of links) {
		const parent = byId.get(link.parentId);
		const child = byId.get(link.childId);
		if (!parent || !child || parent.id === child.id) continue;
		if (child.generation !== parent.generation + 1) continue;
		if (parentOf.has(child.id)) continue;
		parentOf.set(child.id, parent.id);
		const list = childrenOf.get(parent.id) ?? [];
		list.push(child.id);
		childrenOf.set(parent.id, list);
	}

	const generations = [...new Set(units.map(u => u.generation))].sort((a, b) => a - b);
	const left = new Map<string, number>();
	const rowRight = new Map<number, number>();

	const sortedUnits = [...units].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

	const subtreeWidth = (id: string, seen: Set<string>): number => {
		const unit = byId.get(id)!;
		if (seen.has(id)) return unit.width;
		seen.add(id);
		const kids = childrenOf.get(id) ?? [];
		if (kids.length === 0) return unit.width;
		const kidsWidth = kids.reduce((sum, k) => sum + subtreeWidth(k, seen), 0) + gap * (kids.length - 1);
		return Math.max(unit.width, kidsWidth);
	};

	const place = (id: string, subtreeLeft: number, seen: Set<string>): void => {
		const unit = byId.get(id)!;
		if (seen.has(id)) return;
		seen.add(id);
		const sw = subtreeWidth(id, new Set());
		const kids = childrenOf.get(id) ?? [];

		// Keep clear of anything already placed in this row.
		const occupied = rowRight.get(unit.generation);
		let shift = 0;
		if (occupied !== undefined) {
			const minLeft = occupied + gap;
			// The subtree starts at subtreeLeft; the unit itself may be inset.
			if (subtreeLeft < minLeft) shift = minLeft - subtreeLeft;
		}
		const base = subtreeLeft + shift;

		if (kids.length === 0) {
			const x = base + (sw - unit.width) / 2;
			left.set(id, x);
			rowRight.set(unit.generation, x + unit.width);
			return;
		}

		const kidsWidth = kids.reduce((sum, k) => sum + subtreeWidth(k, new Set()), 0) + gap * (kids.length - 1);
		let cursor = base + (sw - kidsWidth) / 2;
		for (const kid of kids) {
			place(kid, cursor, seen);
			cursor += subtreeWidth(kid, new Set()) + gap;
		}
		const first = byId.get(kids[0])!;
		const last = byId.get(kids[kids.length - 1])!;
		const firstCenter = (left.get(first.id) ?? 0) + first.width / 2;
		const lastCenter = (left.get(last.id) ?? 0) + last.width / 2;
		let x = (firstCenter + lastCenter) / 2 - unit.width / 2;

		const occ = rowRight.get(unit.generation);
		if (occ !== undefined && x < occ + gap) {
			// Parent would collide with a neighbor: push the whole subtree right.
			const delta = occ + gap - x;
			shiftSubtree(id, delta, new Set());
			x += delta;
		}
		left.set(id, x);
		rowRight.set(unit.generation, Math.max(rowRight.get(unit.generation) ?? -Infinity, x + unit.width));
	};

	const shiftSubtree = (id: string, delta: number, seen: Set<string>): void => {
		if (seen.has(id)) return;
		seen.add(id);
		const current = left.get(id);
		if (current !== undefined) {
			left.set(id, current + delta);
			const unit = byId.get(id)!;
			rowRight.set(unit.generation, Math.max(rowRight.get(unit.generation) ?? -Infinity, current + delta + unit.width));
		}
		for (const kid of childrenOf.get(id) ?? []) shiftSubtree(kid, delta, seen);
	};

	const seen = new Set<string>();
	// Roots: units without a parent, starting from the top generation.
	for (const gen of generations) {
		for (const unit of sortedUnits) {
			if (unit.generation !== gen || parentOf.has(unit.id) || seen.has(unit.id)) continue;
			place(unit.id, 0, seen);
		}
	}
	// Anything left (cycles) goes after the rest of its row.
	for (const unit of sortedUnits) {
		if (seen.has(unit.id)) continue;
		place(unit.id, 0, seen);
	}

	let minLeft = Infinity;
	let maxRight = -Infinity;
	for (const unit of units) {
		const x = left.get(unit.id) ?? 0;
		minLeft = Math.min(minLeft, x);
		maxRight = Math.max(maxRight, x + unit.width);
	}
	if (!Number.isFinite(minLeft)) return { left, width: 0 };
	if (minLeft !== 0) {
		for (const [id, x] of left) left.set(id, x - minLeft);
		maxRight -= minLeft;
	}
	return { left, width: maxRight };
}

/**
 * Break a label into lines that each fit `maxWidth`.
 * A single token that is still too wide is shortened with an ellipsis.
 */
export function wrapLabelLines(
	text: string,
	maxWidth: number,
	measure: (s: string) => number
): string[] {
	const clean = (text ?? '').trim().replace(/\s+/g, ' ');
	if (!clean) return [];
	if (measure(clean) <= maxWidth) return [clean];

	const words = clean.split(' ');
	const lines: string[] = [];
	let current = '';
	for (const word of words) {
		const next = current ? `${current} ${word}` : word;
		if (current && measure(next) > maxWidth) {
			lines.push(current);
			current = word;
		} else {
			current = next;
		}
	}
	if (current) lines.push(current);
	return lines.map(line => (measure(line) <= maxWidth ? line : fitText(line, maxWidth, measure)));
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
