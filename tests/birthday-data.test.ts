import { describe, expect, it } from 'vitest';
import type { PersonNode } from '../src/core/family-graph';
import {
	birthdayAgeLabel,
	collectBirthdayEntries,
	parseBirthdayDate,
	upcomingEntries,
} from '../src/calendar/birthday-data';

function person(id: string, extra: Partial<PersonNode> = {}): PersonNode {
	return { crId: id, name: id, spouseCrIds: [], childrenCrIds: [], ...extra } as unknown as PersonNode;
}

describe('birthday calendar data', () => {
	it('parses ISO and Brazilian dates', () => {
		expect(parseBirthdayDate('1995-11-22')).toMatchObject({ year: 1995, month: 11, day: 22, text: '22/11/1995' });
		expect(parseBirthdayDate('22/11/1995')).toMatchObject({ year: 1995, month: 11, day: 22 });
		expect(parseBirthdayDate('1956')).toMatchObject({ year: 1956, month: null, day: null });
	});

	it('shows births by default data and death anniversaries only when requested', () => {
		const people = [
			person('eduardo', { name: 'Eduardo', birthDate: '1995-11-22', cr_living: true }),
			person('modesto', { name: 'Modesto', birthDate: '1913-10-23', deathDate: '1967-04-19', cr_living: false }),
		];
		const births = collectBirthdayEntries(people, { births: true, deaths: false, deceased: true, year: 2027 });
		expect(births.map(e => e.crId)).toEqual(['modesto', 'eduardo']);
		expect(births.every(e => e.kind === 'birth')).toBe(true);
		expect(birthdayAgeLabel(births.find(e => e.crId === 'eduardo')!)).toBe('faz 32 anos');
		expect(birthdayAgeLabel(births.find(e => e.crId === 'modesto')!)).toBe('nasceu há 114 anos');

		const deaths = collectBirthdayEntries(people, { births: false, deaths: true, deceased: true, year: 2027 });
		expect(deaths).toHaveLength(1);
		expect(deaths[0].kind).toBe('death');
		expect(birthdayAgeLabel(deaths[0])).toBe('faleceu há 60 anos');
	});

	it('orders upcoming anniversaries from today and wraps the year', () => {
		const entries = collectBirthdayEntries([
			person('a', { name: 'Ana', birthDate: '1990-01-05' }),
			person('b', { name: 'Bruno', birthDate: '1990-12-20' }),
			person('c', { name: 'Caio', birthDate: '1990-01-02' }),
		], { births: true, deaths: false, year: 2027 });
		const upcoming = upcomingEntries(entries, new Date(2026, 11, 28), 3);
		expect(upcoming.map(e => e.crId)).toEqual(['c', 'a', 'b']);
	});
});
