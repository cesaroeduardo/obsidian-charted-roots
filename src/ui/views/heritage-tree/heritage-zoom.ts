/**
 * Pure pan/zoom math for the heritage tree viewport.
 * Wheel/pinch zoom keeps the world point under the cursor fixed;
 * button zoom scales around the viewport center.
 */

export const HERITAGE_ZOOM_MIN = 0.05;
export const HERITAGE_ZOOM_MAX = 2.5;
export const HERITAGE_ZOOM_BUTTON_FACTOR = 1.15;
export const HERITAGE_ZOOM_WHEEL_FACTOR = 1.08;
export const HERITAGE_ZOOM_WHEEL_OUT_FACTOR = 1.25;

export interface HeritagePanZoomState {
	scale: number;
	panX: number;
	panY: number;
}

export function clampHeritageScale(scale: number): number {
	return Math.max(HERITAGE_ZOOM_MIN, Math.min(HERITAGE_ZOOM_MAX, scale));
}

/**
 * Zoom so the world point under (cursorX, cursorY) in viewport coords stays fixed.
 * Viewport coords are relative to the viewport top-left.
 */
export function zoomAtPoint(
	state: HeritagePanZoomState,
	cursorX: number,
	cursorY: number,
	factor: number
): HeritagePanZoomState {
	// Fit-to-view may go below the normal minimum for very large trees.
	// Allow zooming smoothly back in from there without jumping to the minimum.
	const rawScale = state.scale * factor;
	const nextScale = state.scale < HERITAGE_ZOOM_MIN
		? Math.max(state.scale, Math.min(HERITAGE_ZOOM_MAX, rawScale))
		: clampHeritageScale(rawScale);
	if (nextScale === state.scale) {
		return state;
	}

	// World point under cursor before zoom: (cursor - pan) / scale
	const worldX = (cursorX - state.panX) / state.scale;
	const worldY = (cursorY - state.panY) / state.scale;

	return {
		scale: nextScale,
		panX: cursorX - worldX * nextScale,
		panY: cursorY - worldY * nextScale,
	};
}

/** Zoom around the center of a viewport of the given size. */
export function zoomAtCenter(
	state: HeritagePanZoomState,
	viewportWidth: number,
	viewportHeight: number,
	factor: number
): HeritagePanZoomState {
	return zoomAtPoint(state, viewportWidth / 2, viewportHeight / 2, factor);
}

/** Convert a wheel delta into a multiplicative zoom factor (>1 zoom in). */
export function wheelZoomFactor(deltaY: number): number {
	return deltaY > 0 ? 1 / HERITAGE_ZOOM_WHEEL_OUT_FACTOR : HERITAGE_ZOOM_WHEEL_FACTOR;
}

export interface HeritageWheelInput {
	deltaX: number;
	deltaY: number;
	deltaMode?: number;
	ctrlKey?: boolean;
	metaKey?: boolean;
}

export type HeritageWheelGesture =
	| { kind: 'pan'; dx: number; dy: number }
	| { kind: 'zoom'; factor: number };

function wheelPixels(delta: number, deltaMode = 0): number {
	if (deltaMode === 1) return delta * 16;
	if (deltaMode === 2) return delta * 800;
	return delta;
}

/**
 * Trackpad two-finger scroll and a plain mouse wheel pan the canvas.
 * Pinch-to-zoom and Ctrl/Cmd + wheel zoom around the cursor.
 */
export function heritageWheelGesture(event: HeritageWheelInput): HeritageWheelGesture {
	const mode = event.deltaMode ?? 0;
	if (event.ctrlKey || event.metaKey) {
		return { kind: 'zoom', factor: wheelZoomFactor(wheelPixels(event.deltaY, mode)) };
	}
	return {
		kind: 'pan',
		dx: -wheelPixels(event.deltaX, mode),
		dy: -wheelPixels(event.deltaY, mode),
	};
}

export function panBy(state: HeritagePanZoomState, dx: number, dy: number): HeritagePanZoomState {
	return { scale: state.scale, panX: state.panX + dx, panY: state.panY + dy };
}
