import { describe, expect, it } from 'vitest';
import { foldedIncludes, foldSearchText } from '../src/utils/search-normalize';

describe('foldSearchText / foldedIncludes', () => {
	it('folds Portuguese accents', () => {
		expect(foldSearchText('João')).toBe('joao');
		expect(foldSearchText('Árvore')).toBe('arvore');
		expect(foldSearchText('Cordova')).toBe(foldSearchText('Córdova'));
	});

	it('matches names with accents ignored', () => {
		expect(foldedIncludes('Gustavo (João) Rinaldo', 'joao')).toBe(true);
		expect(foldedIncludes('Gustavo (João) Rinaldo', 'JOÃO')).toBe(true);
		expect(foldedIncludes('Alice (mãe de Adriana Pedrosa)', 'mae')).toBe(true);
		expect(foldedIncludes('Alice (mãe de Adriana Pedrosa)', 'mãe')).toBe(true);
		expect(foldedIncludes('Augusto de Cordova (irmão de Marcelo)', 'irmao')).toBe(true);
		expect(foldedIncludes('gustavo-joao-rinaldo', 'joao')).toBe(true);
	});

	it('does not false-positive on unrelated text', () => {
		expect(foldedIncludes('Ernesto de Cordova', 'celina')).toBe(false);
	});
});
