import { describe, expect, it } from 'vitest';
import { birthdayCountdown } from '../src/ui/views/heritage-tree/heritage-dates';

describe('profile birthday countdown', () => {
	it('shows remaining days, tomorrow and today', () => {
		expect(birthdayCountdown('1994-11-21', new Date(2027, 8, 29))).toBe('Faltam 53 dias para o aniversário (33 anos)');
		expect(birthdayCountdown('21/11/1994', new Date(2027, 10, 20, 23))).toBe('Amanhã é aniversário');
		expect(birthdayCountdown('1994-11-21', new Date(2027, 10, 21))).toBe('Hoje é aniversário! 🎂');
		expect(birthdayCountdown('1995-01-03', new Date(2027, 11, 31))).toBe('Faltam 3 dias · segunda-feira, 03/01 (33 anos)');
	});

	it('uses February 28 for leap-day birthdays in non-leap years', () => {
		expect(birthdayCountdown('2000-02-29', new Date(2027, 1, 28))).toBe('Hoje é aniversário! 🎂');
		expect(birthdayCountdown('2000-02-29', new Date(2028, 1, 28))).toBe('Amanhã é aniversário');
		expect(birthdayCountdown('2000-02-29', new Date(2028, 1, 29))).toBe('Hoje é aniversário! 🎂');
	});

	it('only shows countdowns under 90 days', () => {
		const today = new Date(2027, 0, 1);
		const birthday = (days: number): string => {
			const d = new Date(2027, 0, 1 + days);
			return '2000-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
		};
		expect(birthdayCountdown(birthday(89), today)).toContain('Faltam 89 dias para o aniversário');
		expect(birthdayCountdown(birthday(90), today)).toBe('');
		expect(birthdayCountdown(birthday(30), today)).toContain('Faltam 30 dias para o aniversário');
		expect(birthdayCountdown('2001-02-13', new Date(2027, 1, 1))).toBe('Faltam 12 dias · sábado, 13/02 (26 anos)');
	});

	it('requires a known day and month', () => {
		expect(birthdayCountdown('1994', new Date(2027, 0, 1))).toBe('');
		expect(birthdayCountdown('1994-11', new Date(2027, 0, 1))).toBe('');
		expect(birthdayCountdown('', new Date(2027, 0, 1))).toBe('');
		expect(birthdayCountdown('1995-02-31', new Date(2027, 0, 1))).toBe('');
	});
});
