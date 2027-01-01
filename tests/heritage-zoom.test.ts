import { describe, expect, it } from 'vitest';
import {
	clampHeritageScale,
	HERITAGE_ZOOM_MAX,
	HERITAGE_ZOOM_MIN,
	wheelZoomFactor,
	heritageWheelGesture,
	panBy,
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
		expect(clampHeritageScale(0.001)).toBe(HERITAGE_ZOOM_MIN);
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
		expect(wheelZoomFactor(100)).toBe(1 / 1.25);
		expect(wheelZoomFactor(-100)).toBe(1.08);
		expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
	});
});

describe('heritage zoom out limit', () => {
	it('allows zooming out to 5%', () => {
		expect(HERITAGE_ZOOM_MIN).toBe(0.05);
		const before = { scale: 0.35, panX: 20, panY: 10 };
		const after = zoomAtPoint(before, 120, 80, 0.01);
		expect(after.scale).toBe(0.05);
		expect((120 - after.panX) / after.scale).toBeCloseTo((120 - before.panX) / before.scale, 6);
		expect((80 - after.panY) / after.scale).toBeCloseTo((80 - before.panY) / before.scale, 6);
	});

	it('zooms in smoothly after fitting a very large tree below the minimum', () => {
		const fitted = { scale: 0.02, panX: 0, panY: 0 };
		expect(zoomAtPoint(fitted, 100, 100, 0.5)).toEqual(fitted);
		expect(zoomAtPoint(fitted, 100, 100, 1.15).scale).toBeCloseTo(0.023, 6);
	});
});

describe('heritage wheel gestures', () => {
	it('pans with a two-finger trackpad scroll or plain mouse wheel', () => {
		expect(heritageWheelGesture({ deltaX: 12, deltaY: -30 })).toEqual({ kind: 'pan', dx: -12, dy: 30 });
		expect(heritageWheelGesture({ deltaX: 0, deltaY: 3, deltaMode: 1 })).toEqual({ kind: 'pan', dx: -0, dy: -48 });
	});

	it('zooms only when ctrl or cmd is held, including trackpad pinch', () => {
		expect(heritageWheelGesture({ deltaX: 0, deltaY: -10, ctrlKey: true })).toEqual({ kind: 'zoom', factor: 1.08 });
		expect(heritageWheelGesture({ deltaX: 0, deltaY: 10, metaKey: true })).toEqual({ kind: 'zoom', factor: 1 / 1.25 });
	});

	it('moves the canvas without changing scale', () => {
		expect(panBy({ scale: 0.8, panX: 10, panY: 20 }, -4, 6)).toEqual({ scale: 0.8, panX: 6, panY: 26 });
	});
});
