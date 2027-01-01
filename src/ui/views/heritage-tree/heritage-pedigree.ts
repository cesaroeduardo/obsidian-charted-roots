import type { HeritagePersonCard, HeritageTreeModel } from './types';

export interface PedigreeMetrics {
	width: number;
	height: number;
	avatar: number;
}

export function pedigreeMetrics(generation: number): PedigreeMetrics {
	if (generation === 0) return { width: 270, height: 112, avatar: 88 };
	if (generation === 1) return { width: 240, height: 92, avatar: 62 };
	if (generation === 2) return { width: 220, height: 86, avatar: 54 };
	if (generation === 3) return { width: 190, height: 52, avatar: 34 };
	return { width: 154, height: 30, avatar: 0 };
}

export function pedigreeVerticalGap(generation: number): number {
	return [48, 32, 20, 12, 6][generation] ?? 4;
}

function columnGap(generation: number): number {
	return [64, 52, 44, 36][generation] ?? 30;
}

export interface PedigreeNode {
	sosa: number;
	generation: number;
	person: HeritagePersonCard;
	lineage: 'root' | 'paternal' | 'maternal';
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface PedigreeConnector {
	sosa: number;
	d: string;
	midX: number;
}

export interface PedigreeLayout {
	nodes: PedigreeNode[];
	connectors: PedigreeConnector[];
	width: number;
	height: number;
	lastGeneration: number;
}

type Contour = Map<number, { top: number; bottom: number }>;

/** Horizontal pedigree with deterministic, zoom-independent coordinates. */
export function layoutPedigree(model: HeritageTreeModel): PedigreeLayout {
	const byId = new Map<string, HeritagePersonCard>();
	for (const p of model.people) {
		if (!byId.has(p.crId)) byId.set(p.crId, p);
	}
	const bySosa = new Map<number, HeritagePersonCard>();
	const root = byId.get(model.rootCrId);
	const visited = new Set<string>();

	// Follow parent links: enriched spouses can share a Sosa number with the person.
	const queue: Array<{ person: HeritagePersonCard; sosa: number; gen: number }> = root
		? [{ person: root, sosa: 1, gen: 0 }]
		: [];
	for (let i = 0; i < queue.length; i++) {
		const current = queue[i];
		if (visited.has(current.person.crId)) continue;
		visited.add(current.person.crId);
		bySosa.set(current.sosa, current.person);
		if (current.gen >= model.generations) continue;
		[current.person.fatherCrId, current.person.motherCrId].forEach((id, index) => {
			if (!id) return;
			const person = byId.get(id);
			const sosa = current.sosa * 2 + index;
			// Spouses are appended with another person's generation; require the matching position.
			if (person && person.sosa === sosa && person.generation === current.gen + 1) {
				queue.push({ person, sosa, gen: current.gen + 1 });
			}
		});
	}

	const nodes = new Map<number, PedigreeNode>();
	const lastGeneration = Math.max(0, ...Array.from(bySosa.keys(), s => Math.floor(Math.log2(s))));
	const columns: number[] = [];
	let x = 16;
	for (let gen = 0; gen <= lastGeneration; gen++) {
		columns.push(x);
		x += pedigreeMetrics(gen).width + columnGap(gen);
	}

	const build = (sosa: number, gen: number): Contour => {
		const person = bySosa.get(sosa)!;
		const metrics = pedigreeMetrics(gen);
		let branch = sosa;
		while (branch > 3) branch = Math.floor(branch / 2);
		const lineage = branch === 1 ? 'root' : branch === 2 ? 'paternal' : 'maternal';

		const self: PedigreeNode = {
			sosa, generation: gen, person, lineage,
			x: columns[gen], y: -metrics.height / 2,
			width: metrics.width, height: metrics.height,
		};
		nodes.set(sosa, self);
		const contour: Contour = new Map([[gen, { top: self.y, bottom: self.y + self.height }]]);

		const shift = (parentSosa: number, delta: number, c: Contour) => {
			const visit = (s: number) => {
				const n = nodes.get(s);
				if (!n) return;
				n.y += delta;
				visit(s * 2);
				visit(s * 2 + 1);
			};
			visit(parentSosa);
			for (const [g, range] of c) {
				const top = range.top + delta;
				const bottom = range.bottom + delta;
				const existing = contour.get(g);
				contour.set(g, existing
					? { top: Math.min(existing.top, top), bottom: Math.max(existing.bottom, bottom) }
					: { top, bottom });
			}
		};

		const father = sosa * 2;
		const mother = sosa * 2 + 1;
		const hasFather = bySosa.has(father);
		const hasMother = bySosa.has(mother);
		if (hasFather && hasMother) {
			const upper = build(father, gen + 1);
			const lower = build(mother, gen + 1);
			let distance = metrics.height / 2 + pedigreeMetrics(gen + 1).height / 2;
			for (const [g, a] of upper) {
				const b = lower.get(g);
				if (b) distance = Math.max(distance, a.bottom - b.top + pedigreeVerticalGap(g));
			}
			// Keep father and mother on opposite sides of the child.
			distance = Math.ceil(distance / 2) * 2;
			shift(father, -distance / 2, upper);
			shift(mother, distance / 2, lower);
		} else if (hasFather || hasMother) {
			const parent = hasFather ? father : mother;
			const c = build(parent, gen + 1);
			const parentMetrics = pedigreeMetrics(gen + 1);
			const offset = Math.ceil(Math.max(metrics.height, parentMetrics.height) / 2
				+ parentMetrics.height / 2 + pedigreeVerticalGap(gen + 1));
			const distance = hasMother ? offset : -offset;
			shift(parent, distance, c);
		}
		return contour;
	};

	if (!root) return { nodes: [], connectors: [], width: 0, height: 0, lastGeneration: 0 };
	const contour = build(1, 0);
	const minY = Math.min(...Array.from(contour.values(), c => c.top));
	const maxY = Math.max(...Array.from(contour.values(), c => c.bottom));
	const offset = 16 - minY;
	for (const node of nodes.values()) node.y += offset;

	const connectors: PedigreeConnector[] = [];
	for (const child of nodes.values()) {
		const parents = [nodes.get(child.sosa * 2), nodes.get(child.sosa * 2 + 1)]
			.filter((p): p is PedigreeNode => !!p);
		if (parents.length === 0) continue;
		const startX = child.x + child.width;
		const startY = child.y + child.height / 2;
		const endX = parents[0].x;
		const midX = Math.round((startX + endX) / 2);
		const ys = [startY, ...parents.map(p => p.y + p.height / 2)];
		// One path draws the common vertical segment only once.
		const parts = [
			`M ${startX} ${startY} H ${midX}`,
			`M ${midX} ${Math.min(...ys)} V ${Math.max(...ys)}`,
			...parents.map(p => `M ${midX} ${p.y + p.height / 2} H ${p.x}`),
		];
		connectors.push({ sosa: child.sosa, d: parts.join(' '), midX });
	}

	const lastWidth = pedigreeMetrics(lastGeneration).width;
	return {
		nodes: Array.from(nodes.values()),
		connectors,
		width: columns[lastGeneration] + lastWidth + (lastGeneration > 0 ? 48 : 0) + 16,
		height: maxY - minY + 32,
		lastGeneration,
	};
}
