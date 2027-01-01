import { describe, expect, it } from 'vitest';
import {
	clampHeritageScale,
	HERITAGE_ZOOM_MAX,
	HERITAGE_ZOOM_MIN,
	wheelZoomFactor,
	zoomAtCenter,
	zoomAtPoint,
} from '../src/ui/views/heritage-tree/heritage-zoom';

describe('heritage zoomAtPoint', () => {
	it('keeps the world point under the cursor fixed when zooming in', () => {
		const before = { scale: 1, panX: 40, panY: 20 };
		const cursorX = 200;
		const cursorY = 150;
		const worldX = (cursorX - before.panX) / before.scale;
		const worldY = (cursorY - before.panY) / before.scale;

		const after = zoomAtPoint(before, cursorX, cursorY, 1.08);

		expect(after.scale).toBeCloseTo(1.08, 6);
		expect((cursorX - after.panX) / after.scale).toBeCloseTo(worldX, 6);
		expect((cursorY - after.panY) / after.scale).toBeCloseTo(worldY, 6);
	});

	it('keeps the world point under the cursor fixed when zooming out', () => {
		const before = { scale: 1.5, panX: -30, panY: 80 };
		const cursorX = 90;
		const cursorY = 40;
		const worldX = (cursorX - before.panX) / before.scale;
		const worldY = (cursorY - before.panY) / before.scale;

		const after = zoomAtPoint(before, cursorX, cursorY, 1 / 1.08);

		expect((cursorX - after.panX) / after.scale).toBeCloseTo(worldX, 6);
		expect((cursorY - after.panY) / after.scale).toBeCloseTo(worldY, 6);
	});

	it('clamps to min/max scale', () => {
		expect(clampHeritageScale(0.01)).toBe(HERITAGE_ZOOM_MIN);
		expect(clampHeritageScale(99)).toBe(HERITAGE_ZOOM_MAX);
		const atMin = zoomAtPoint({ scale: HERITAGE_ZOOM_MIN, panX: 0, panY: 0 }, 10, 10, 0.5);
		expect(atMin.scale).toBe(HERITAGE_ZOOM_MIN);
	});

	it('zooms buttons around viewport center', () => {
		const before = { scale: 1, panX: 0, panY: 0 };
		const after = zoomAtCenter(before, 400, 300, 1.15);
		const cx = 200;
		const cy = 150;
		const worldX = (cx - before.panX) / before.scale;
		const worldY = (cy - before.panY) / before.scale;
		expect((cx - after.panX) / after.scale).toBeCloseTo(worldX, 6);
		expect((cy - after.panY) / after.scale).toBeCloseTo(worldY, 6);
	});

	it('maps wheel delta to zoom factor', () => {
		expect(wheelZoomFactor(100)).toBeLessThan(1);
		expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
	});
});
