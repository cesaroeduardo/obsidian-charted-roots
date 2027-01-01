import { describe, expect, it } from 'vitest';
import {
	CARTO_VOYAGER_TILE_URL,
	getCartoVoyagerTileUrl,
	withCartoApiKey,
} from '../src/maps/carto-tile-url';

describe('CARTO tile URL helpers', () => {
	it('returns the base URL unchanged when no key is set', () => {
		expect(withCartoApiKey(CARTO_VOYAGER_TILE_URL, '')).toBe(CARTO_VOYAGER_TILE_URL);
		expect(withCartoApiKey(CARTO_VOYAGER_TILE_URL, null)).toBe(CARTO_VOYAGER_TILE_URL);
		expect(withCartoApiKey(CARTO_VOYAGER_TILE_URL, undefined)).toBe(CARTO_VOYAGER_TILE_URL);
		expect(getCartoVoyagerTileUrl()).toBe(CARTO_VOYAGER_TILE_URL);
	});

	it('appends ?key= when the URL has no query string', () => {
		expect(withCartoApiKey(CARTO_VOYAGER_TILE_URL, 'abc123')).toBe(
			`${CARTO_VOYAGER_TILE_URL}?key=abc123`
		);
	});

	it('appends &key= when the URL already has a query string', () => {
		const url = 'https://example.com/tiles/{z}/{x}/{y}.png?foo=1';
		expect(withCartoApiKey(url, 'secret')).toBe(
			'https://example.com/tiles/{z}/{x}/{y}.png?foo=1&key=secret'
		);
	});

	it('URL-encodes the key', () => {
		expect(withCartoApiKey(CARTO_VOYAGER_TILE_URL, 'a b/c')).toBe(
			`${CARTO_VOYAGER_TILE_URL}?key=a%20b%2Fc`
		);
	});

	it('trims whitespace from the key', () => {
		expect(getCartoVoyagerTileUrl('  my-key  ')).toBe(
			`${CARTO_VOYAGER_TILE_URL}?key=my-key`
		);
	});
});
