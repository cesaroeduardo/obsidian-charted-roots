import type { PersonNode } from '../core/family-graph';
import { presumedDeceasedByAge } from '../ui/views/heritage-tree/heritage-dates';

export interface BirthdayDate {
	year: number | null;
	month: number | null;
	day: number | null;
	text: string;
}

export interface BirthdayEntry {
	crId: string;
	name: string;
	kind: 'birth' | 'death';
	month: number;
	day: number | null;
	year: number | null;
	dateText: string;
	/** Age completed on a birth anniversary, or years since death. */
	years: number | null;
	living: boolean;
	lifeState?: LifeState;
	sex?: string | null;
}

const MONTHS: Record<string, number> = {
	jan: 1, janeiro: 1, january: 1,
	fev: 2, fevereiro: 2, feb: 2, february: 2,
	mar: 3, marco: 3, march: 3,
	abr: 4, abril: 4, apr: 4, april: 4,
	mai: 5, maio: 5, may: 5,
	jun: 6, junho: 6, june: 6,
	jul: 7, julho: 7, july: 7,
	ago: 8, agosto: 8, aug: 8, august: 8,
	set: 9, setembro: 9, sep: 9, sept: 9, september: 9,
	out: 10, outubro: 10, oct: 10, october: 10,
	nov: 11, novembro: 11, november: 11,
	dez: 12, dezembro: 12, dec: 12, december: 12,
};

const pad = (n: number): string => String(n).padStart(2, '0');

export function parseBirthdayDate(value: string | number | null | undefined): BirthdayDate | null {
	if (value === undefined || value === null) return null;
	let s = String(value).trim();
	if (!s) return null;
	s = s.replace(/\s*T\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/, '');
	s = s.replace(/^(?:c\.|ca\.?|circa|about|abt|cal|est|approx(?:imately)?|aprox\.?|~)\s*/i, '');
	s = s.replace(/^(?:BEF|BEFORE|AFT|AFTER|antes de|depois de)\s+/i, '');
	s = s.replace(/\?$/, '').trim();

	let year: number | null = null;
	let month: number | null = null;
	let day: number | null = null;
	let m: RegExpMatchArray | null;

	if ((m = s.match(/^(\d{3,4})$/))) {
		year = Number(m[1]);
	} else if ((m = s.match(/^(\d{3,4})-(\d{1,2})(?:-(\d{1,2}))?$/))) {
		year = Number(m[1]);
		month = Number(m[2]);
		day = m[3] ? Number(m[3]) : null;
	} else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{3,4})$/))) {
		day = Number(m[1]);
		month = Number(m[2]);
		year = Number(m[3]);
	} else {
		const normalized = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
		if ((m = normalized.match(/^(?:(\d{1,2})(?:\s+de)?\s+)?([a-z]+)\.?(?:\s+de)?\s+(\d{3,4})$/))) {
			const found = MONTHS[m[2]];
			if (!found) return null;
			day = m[1] ? Number(m[1]) : null;
			month = found;
			year = Number(m[3]);
		} else {
			return null;
		}
	}

	if (month !== null && (month < 1 || month > 12)) return null;
	if (day !== null && (day < 1 || day > 31)) day = null;

	let text = '';
	if (day !== null && month !== null && year !== null) text = pad(day) + '/' + pad(month) + '/' + String(year);
	else if (month !== null && year !== null) text = pad(month) + '/' + String(year);
	else if (year !== null) text = String(year);

	return { year, month, day, text };
}

export type LifeState = 'living' | 'deceased' | 'unknown';

function birthYearOf(person: PersonNode): number | null {
	const match = String(person.birthDate ?? '').match(/(\d{3,4})/);
	return match ? Number(match[1]) : null;
}

export function lifeStateOf(person: PersonNode, status?: string | null, today: Date = new Date()): LifeState {
	const normalized = String(status ?? '').trim().toLowerCase();
	if (person.deathDate) return 'deceased';
	if (normalized === 'falecido' || normalized === 'falecida') return 'deceased';
	if (person.cr_living === false) return 'deceased';
	if (presumedDeceasedByAge(person.birthDate ? String(person.birthDate) : null, null, today)) return 'deceased';
	const year = birthYearOf(person);
	const age = year === null ? null : today.getFullYear() - year;
	if ((normalized === '' || normalized === 'desconhecido' || normalized === 'desconhecida') && age !== null && age >= 100) {
		return 'unknown';
	}
	return 'living';
}

function isLiving(person: PersonNode): boolean {
	return lifeStateOf(person) === 'living';
}

export function collectBirthdayEntries(
	people: PersonNode[],
	options: { births: boolean; deaths: boolean; year: number; living?: boolean; deceased?: boolean; statusOf?: (person: PersonNode) => string | null }

): BirthdayEntry[] {
	const entries: BirthdayEntry[] = [];
	for (const person of people) {
		const state = lifeStateOf(person, options.statusOf?.(person));
		const living = state === 'living';
		const includeLiving = options.living !== false;
		const includeDeceased = options.deceased === true;
		if (living && !includeLiving) continue;
		if (!living && !includeDeceased) continue;
		if (options.births && person.birthDate) {
			const parsed = parseBirthdayDate(person.birthDate);
			if (parsed?.month) {
				const years = parsed.year !== null ? options.year - parsed.year : null;
				entries.push({
					crId: person.crId,
					name: person.name,
					kind: 'birth',
					month: parsed.month,
					day: parsed.day,
					year: parsed.year,
					dateText: parsed.text,
					years: years !== null && years >= 0 ? years : null,
					living,
					lifeState: state,
					sex: person.sex ?? null,
				});
			}
		}
		if (options.deaths && person.deathDate) {
			const parsed = parseBirthdayDate(person.deathDate);
			if (parsed?.month) {
				const years = parsed.year !== null ? options.year - parsed.year : null;
				entries.push({
					crId: person.crId,
					name: person.name,
					kind: 'death',
					month: parsed.month,
					day: parsed.day,
					year: parsed.year,
					dateText: parsed.text,
					years: years !== null && years >= 0 ? years : null,
					living: false,
					lifeState: state,
					sex: person.sex ?? null,
				});
			}
		}
	}
	return entries.sort((a, b) =>
		a.month - b.month || (a.day ?? 99) - (b.day ?? 99) || a.name.localeCompare(b.name, 'pt')
	);
}

export function entriesForMonth(entries: BirthdayEntry[], month: number): BirthdayEntry[] {
	return entries.filter(entry => entry.month === month);
}

export function daysInMonth(year: number, month: number): number {
	return new Date(year, month, 0).getDate();
}

/** Upcoming anniversaries from today, wrapping into the next year. */
export function upcomingEntries(entries: BirthdayEntry[], today: Date, limit = 8): BirthdayEntry[] {
	const start = today.getMonth() * 100 + today.getDate();
	const scored = entries
		.filter(entry => entry.day !== null)
		.map(entry => {
			const key = (entry.month - 1) * 100 + (entry.day ?? 1);
			const delta = key >= start ? key - start : key + 1200 - start;
			return { entry, delta };
		})
		.sort((a, b) => a.delta - b.delta || a.entry.name.localeCompare(b.entry.name, 'pt'));
	return scored.slice(0, limit).map(item => item.entry);
}

export function birthdayAgeLabel(entry: BirthdayEntry): string {
	if (entry.years === null) return '';
	if (entry.kind === 'death') {
		return entry.years === 1 ? 'faleceu há 1 ano' : 'faleceu há ' + String(entry.years) + ' anos';
	}
	if (entry.lifeState === 'unknown') return 'situação desconhecida';
	if (!entry.living) {
		return entry.years === 1 ? 'nasceu há 1 ano' : 'nasceu há ' + String(entry.years) + ' anos';
	}
	return entry.years === 1 ? 'faz 1 ano' : 'faz ' + String(entry.years) + ' anos';
}

export const MONTH_NAMES_PT = [
	'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
	'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
