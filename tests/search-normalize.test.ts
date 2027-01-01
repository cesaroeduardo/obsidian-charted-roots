import { describe, expect, it } from 'vitest';
import { foldedIncludes, foldSearchText } from '../src/utils/search-normalize';

describe('foldSearchText / foldedIncludes', () => {
	it('folds Portuguese accents', () => {
		expect(foldSearchText('João')).toBe('joao');
		expect(foldSearchText('Árvore')).toBe('arvore');
		expect(foldSearchText('Cesaro')).toBe(foldSearchText('Césaro'));
	});

	it('matches names with accents ignored', () => {
		expect(foldedIncludes('Giovanni (João) Rodegher', 'joao')).toBe(true);
		expect(foldedIncludes('Giovanni (João) Rodegher', 'JOÃO')).toBe(true);
		expect(foldedIncludes('Angela (mãe de Anna Paternoster)', 'mae')).toBe(true);
		expect(foldedIncludes('Angela (mãe de Anna Paternoster)', 'mãe')).toBe(true);
		expect(foldedIncludes('Armando de Cesaro (irmão de Modesto)', 'irmao')).toBe(true);
		expect(foldedIncludes('giovanni-joao-rodegher', 'joao')).toBe(true);
	});

	it('does not false-positive on unrelated text', () => {
		expect(foldedIncludes('Eduardo de Cesaro', 'carla')).toBe(false);
	});
});
