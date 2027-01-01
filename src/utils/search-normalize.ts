/**
 * Fold text for accent-insensitive search matching.
 * "João" / "Joao", "Cordova" / "Córdova" compare equal after folding.
 */
export function foldSearchText(value: string): string {
	return value
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase();
}

/**
 * True when `haystack` contains `needle` after accent/case folding.
 */
export function foldedIncludes(haystack: string, needle: string): boolean {
	if (!needle) return true;
	return foldSearchText(haystack).includes(foldSearchText(needle));
}
