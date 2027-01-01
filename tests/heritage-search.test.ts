import { describe, expect, it } from 'vitest';
import {
	defaultHeritageRoot,
	HeritageNavigator,
	heritageSearchYears,
	searchHeritagePeople,
} from '../src/ui/views/heritage-tree/heritage-search';

const people = [
	{ crId: '1', name: 'Antônio João da Silva', birthDate: '1901-02-03', deathDate: '1970' },
	{ crId: '2', name: 'João César', birthDate: '1920' },
	{ crId: '3', name: 'Joao', deathDate: '1980' },
	{ crId: '4', name: 'Maria Córdova' },
];

describe('heritage search', () => {
	it('ignores accents and case and ranks the best matches first', () => {
		expect(searchHeritagePeople(people, 'CORDOVA').map(p => p.crId)).toEqual(['4']);
		expect(searchHeritagePeople(people, 'joao').map(p => p.crId)).toEqual(['3', '2', '1']);
		expect(searchHeritagePeople(people, 'antônio silva').map(p => p.crId)).toEqual(['1']);
		expect(searchHeritagePeople(people, '  ')).toEqual([]);
	});

	it('shows only the recorded years', () => {
		expect(people.map(heritageSearchYears)).toEqual(['1901 - 1970', '1920', '? - 1980', '']);
	});

	it('keeps back history and returns to the default root', () => {
		let current = '1';
		const calls: Array<[string, boolean]> = [];
		const nav = new HeritageNavigator({
			getPeople: () => people,
			getCurrent: () => current,
			setCurrent: (id, center) => { current = id; calls.push([id, center]); },
			getDefault: () => defaultHeritageRoot('ernesto-de-cordova', id => id === 'ernesto-de-cordova'),
		});
		nav.select('2');
		nav.select('3');
		expect(nav.canGoBack()).toBe(true);
		nav.back();
		expect(current).toBe('2');
		nav.goToDefault();
		expect(current).toBe('ernesto-de-cordova');
		nav.back();
		nav.back();
		expect(current).toBe('1');
		expect(nav.canGoBack()).toBe(false);
		expect(calls[0]).toEqual(['2', true]);
	});
});
