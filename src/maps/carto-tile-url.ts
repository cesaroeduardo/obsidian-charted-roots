/**
 * CARTO Basemaps tile URL helpers.
 *
 * CARTO Voyager tiles are used instead of tile.openstreetmap.org because
 * Obsidian's Electron sends an app:// referrer that OSM rejects. CARTO now
 * requires a free personal API key via ?key= on tile URLs.
 *
 * @see https://carto.com/basemaps/apikey
 */

export const CARTO_VOYAGER_TILE_URL =
	'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';

export const CARTO_ATTRIBUTION =
	'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

/**
 * Append a CARTO API key to a tile URL template when provided.
 * Leaves the URL unchanged when the key is empty.
 * Never logs the key.
 */
export function withCartoApiKey(tileUrl: string, apiKey: string | undefined | null): string {
	const key = typeof apiKey === 'string' ? apiKey.trim() : '';
	if (!key) return tileUrl;

	const separator = tileUrl.includes('?') ? '&' : '?';
	return `${tileUrl}${separator}key=${encodeURIComponent(key)}`;
}

/**
 * Build the Voyager tile URL, optionally with a CARTO API key.
 */
export function getCartoVoyagerTileUrl(apiKey?: string | null): string {
	return withCartoApiKey(CARTO_VOYAGER_TILE_URL, apiKey);
}
