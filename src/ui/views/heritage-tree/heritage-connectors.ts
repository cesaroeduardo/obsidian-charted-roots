/** Rounded elbows for orthogonal heritage connectors. */

export interface ConnectorPoint {
	x: number;
	y: number;
}

const ELBOW_RADIUS = 11;

function fmt(n: number): string {
	return String(Math.round(n * 100) / 100);
}

function dist(a: ConnectorPoint, b: ConnectorPoint): number {
	return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Turn an orthogonal polyline into a path whose corners are quadratic curves. */
export function roundedPolyline(points: ConnectorPoint[], radius = ELBOW_RADIUS): string {
	const pts: ConnectorPoint[] = [];
	for (const point of points) {
		const prev = pts[pts.length - 1];
		if (prev && dist(prev, point) < 0.4) continue;
		pts.push(point);
	}
	if (pts.length === 0) return '';
	if (pts.length === 1) return 'M ' + fmt(pts[0].x) + ' ' + fmt(pts[0].y);
	const parts = ['M ' + fmt(pts[0].x) + ' ' + fmt(pts[0].y)];
	for (let i = 1; i < pts.length - 1; i++) {
		const prev = pts[i - 1];
		const cur = pts[i];
		const next = pts[i + 1];
		const d1 = dist(prev, cur);
		const d2 = dist(cur, next);
		const v1x = (cur.x - prev.x) / d1;
		const v1y = (cur.y - prev.y) / d1;
		const v2x = (next.x - cur.x) / d2;
		const v2y = (next.y - cur.y) / d2;
		const cross = v1x * v2y - v1y * v2x;
		const dot = v1x * v2x + v1y * v2y;
		if (Math.abs(cross) < 0.01 && dot > 0) {
			parts.push('L ' + fmt(cur.x) + ' ' + fmt(cur.y));
			continue;
		}
		const rr = Math.min(radius, d1 / 2, d2 / 2);
		const sx = cur.x - v1x * rr;
		const sy = cur.y - v1y * rr;
		const ex = cur.x + v2x * rr;
		const ey = cur.y + v2y * rr;
		parts.push('L ' + fmt(sx) + ' ' + fmt(sy));
		parts.push('Q ' + fmt(cur.x) + ' ' + fmt(cur.y) + ' ' + fmt(ex) + ' ' + fmt(ey));
	}
	const last = pts[pts.length - 1];
	parts.push('L ' + fmt(last.x) + ' ' + fmt(last.y));
	return parts.join(' ');
}

/** Re-draw M/H/V subpaths with rounded elbows, keeping straight segments straight. */
export function roundOrthogonalPath(d: string, radius = ELBOW_RADIUS): string {
	const tokens = d.trim().split(/\s+/);
	const subpaths: ConnectorPoint[][] = [];
	let current: ConnectorPoint[] | null = null;
	let i = 0;
	while (i < tokens.length) {
		const cmd = tokens[i];
		if (cmd === 'M') {
			current = [{ x: Number(tokens[i + 1]), y: Number(tokens[i + 2]) }];
			subpaths.push(current);
			i += 3;
		} else if (cmd === 'H' && current) {
			const last = current[current.length - 1];
			current.push({ x: Number(tokens[i + 1]), y: last.y });
			i += 2;
		} else if (cmd === 'V' && current) {
			const last = current[current.length - 1];
			current.push({ x: last.x, y: Number(tokens[i + 1]) });
			i += 2;
		} else if (cmd === 'L' && current) {
			current.push({ x: Number(tokens[i + 1]), y: Number(tokens[i + 2]) });
			i += 3;
		} else {
			i += 1;
		}
	}
	return subpaths.map(points => roundedPolyline(points, radius)).filter(Boolean).join(' ');
}
