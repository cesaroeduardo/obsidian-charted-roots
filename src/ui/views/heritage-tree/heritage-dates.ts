import type { HeritagePersonCard } from './types';

interface LifeDate {
	year: number;
	month: number | null;
	day: number | null;
	approximate: boolean;
	uncertainBound: boolean;
	text: string;
}

const MONTH_NAMES: Record<string, number> = {
	jan: 1, janeiro: 1, january: 1,
	fev: 2, feb: 2, fevereiro: 2, february: 2,
	mar: 3, marco: 3, march: 3,
	abr: 4, apr: 4, abril: 4, april: 4,
	mai: 5, may: 5, maio: 5,
	jun: 6, junho: 6, june: 6,
	jul: 7, julho: 7, july: 7,
	ago: 8, aug: 8, agosto: 8, august: 8,
	set: 9, sep: 9, sept: 9, setembro: 9, september: 9,
	out: 10, oct: 10, outubro: 10, october: 10,
	nov: 11, novembro: 11, november: 11,
	dez: 12, dec: 12, dezembro: 12, december: 12,
};

const pad = (n: number): string => String(n).padStart(2, '0');

function parseLifeDate(value: string | number | null | undefined): LifeDate | null {
	if (value === undefined || value === null) return null;
	let s = String(value).trim();
	if (!s) return null;
	s = s.replace(/\s*T\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$/, '');

	const range = s.match(/^BET\s+(\d{3,4})\s+AND\s+(\d{3,4})$/i);
	if (range) {
		return {
			year: Number(range[1]), month: null, day: null,
			approximate: true, uncertainBound: true,
			text: range[1] + ' – ' + range[2],
		};
	}

	let approximate = false;
	let uncertainBound = false;
	let boundPrefix = '';
	const approx = s.match(/^(?:c\.|ca\.?|circa|about|abt|cal|est|approx(?:imately)?|aprox\.?|~)\s*/i);
	if (approx) {
		approximate = true;
		s = s.slice(approx[0].length).trim();
	}
	const bound = s.match(/^(BEF|BEFORE|AFT|AFTER|antes de|depois de)\s+(.+)$/i);
	if (bound) {
		approximate = true;
		uncertainBound = true;
		boundPrefix = /^(BEF|BEFORE|antes de)$/i.test(bound[1]) ? 'antes de ' : 'depois de ';
		s = bound[2].trim();
	}
	if (s.endsWith('?')) {
		approximate = true;
		s = s.slice(0, -1).trim();
	}

	let year = 0;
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
	} else if ((m = s.match(/^(\d{1,2})\/(\d{3,4})$/))) {
		month = Number(m[1]);
		year = Number(m[2]);
	} else {
		const normalized = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
		if ((m = normalized.match(/^(?:(\d{1,2})(?:\s+de)?\s+)?([a-z]+)\.?(?:\s+de)?\s+(\d{3,4})$/))) {
			const found = MONTH_NAMES[m[2]];
			if (found) {
				day = m[1] ? Number(m[1]) : null;
				month = found;
				year = Number(m[3]);
			}
		}
	}

	if (!year) {
		const fallback = s.match(/(\d{3,4})/);
		if (!fallback) return null;
		year = Number(fallback[0]);
		approximate = true;
	}

	if (month !== null && (month < 1 || month > 12)) {
		month = null;
		day = null;
		approximate = true;
	}
	if (month !== null && day !== null) {
		const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
		const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
		if (day < 1 || day > days) {
			day = null;
			approximate = true;
		}
	}

	const yearText = String(year);
	let text = yearText;
	if (month !== null && day !== null) text = [pad(day), pad(month), yearText].join('/');
	else if (month !== null) text = [pad(month), yearText].join('/');

	return {
		year, month, day, approximate, uncertainBound,
		text: uncertainBound ? boundPrefix + text : text,
	};
}

function ageLabel(birth: LifeDate, end: Pick<LifeDate, 'year' | 'month' | 'day' | 'approximate' | 'uncertainBound'>): string | null {
	if (birth.uncertainBound || end.uncertainBound) return null;
	let age = end.year - birth.year;
	const exact = birth.month !== null && birth.day !== null && end.month !== null && end.day !== null;
	if (exact) {
		const beforeDay = end.day! < birth.day!;
		if (end.month! < birth.month! || (end.month === birth.month && beforeDay)) age--;
	} else if (
		birth.month !== null && end.month !== null &&
		end.month < birth.month
	) {
		age--;
	}
	if (age < 0) return null;
	const approximate = !exact || birth.approximate || end.approximate;
	return (approximate ? '~' : '') + String(age) + (age === 1 ? ' ano' : ' anos');
}


/** Born 110+ years ago with no death date is treated as deceased. */
export function presumedDeceasedByAge(birthDate: string | null | undefined, deathDate: string | null | undefined, today: Date = new Date()): boolean {
	if (deathDate) return false;
	const match = String(birthDate ?? '').match(/(\d{3,4})/);
	if (!match) return false;
	return today.getFullYear() - Number(match[1]) >= 110;
}

/** Format life dates and age for every heritage view and its tooltips. */
export function formatLifeLabel(card: HeritagePersonCard, today: Date = new Date()): string {
	const birth = parseLifeDate(card.birthDate || card.birthYear);
	const death = parseLifeDate(card.deathDate || card.deathYear);

	if (card.isLiving) {
		if (!birth) return '';
		const age = ageLabel(birth, {
			year: today.getFullYear(),
			month: today.getMonth() + 1,
			day: today.getDate(),
			approximate: false,
			uncertainBound: false,
		});
		return age ? birth.text + ' · ' + age : birth.text;
	}

	if (birth && death) {
		const age = ageLabel(birth, death);
		const dates = birth.text + ' – ' + death.text;
		return age ? dates + ' · ' + age : dates;
	}
	if (birth) return birth.text + ' – ?';
	if (death) return '† ' + death.text;
	return '†';
}

export function formatCardYear(value: string | number | null | undefined): string {
	const parsed = parseLifeDate(value);
	if (parsed) return String(parsed.year);
	return value === undefined || value === null ? '' : String(value).trim();
}

/** Year-only life dates displayed on tree cards and in the fan chart. */
export function formatCardLifeLabel(card: HeritagePersonCard): string {
	const birth = parseLifeDate(card.birthDate || card.birthYear);
	const death = parseLifeDate(card.deathDate || card.deathYear);
	if (card.isLiving) return birth ? String(birth.year) : '';
	if (birth && death) return String(birth.year) + ' – ' + String(death.year);
	if (birth) return String(birth.year) + ' – ?';
	if (death) return '† ' + String(death.year);
	return '†';
}

/** Year-only dates with a deceased marker and age, for non-fan tree cards. */
export function formatTreeCardLifeLabel(card: HeritagePersonCard, today: Date = new Date()): string {
	const birth = parseLifeDate(card.birthDate || card.birthYear);
	const death = parseLifeDate(card.deathDate || card.deathYear);
	const base = formatCardLifeLabel(card);
	const label = !card.isLiving && birth ? '† ' + base : base;
	if (!birth || (!card.isLiving && !death)) return label;
	const age = ageLabel(birth, card.isLiving ? {
		year: today.getFullYear(),
		month: today.getMonth() + 1,
		day: today.getDate(),
		approximate: false,
		uncertainBound: false,
	} : death!);
	if (!age) return label;
	const numericAge = age.replace(/^~/, '').replace(/ anos?$/, '');
	return label + ' (' + numericAge + ')';
}

export function formatClassicCardDates(
	birthDate: string | number | null | undefined,
	deathDate: string | number | null | undefined,
	living?: boolean,
): { birth: string; death: string; both: string } {
	const birth = formatCardYear(birthDate);
	const death = formatCardYear(deathDate);
	const deceased = !!death || living === false ||
		presumedDeceasedByAge(birthDate ? String(birthDate) : null, deathDate ? String(deathDate) : null);
	const both = formatTreeCardLifeLabel({
		birthDate: birthDate ? String(birthDate) : null,
		deathDate: deathDate ? String(deathDate) : null,
		birthYear: null,
		deathYear: null,
		isLiving: !deceased,
	} as HeritagePersonCard);
	if (!deceased) return { birth: both, death: '', both };
	return {
		birth: birth ? '† ' + birth : '',
		death: death ? '† ' + death : '†',
		both,
	};
}

/** Compact description below a person's name in the fan chart. */
export function formatFanLifeLabel(card: HeritagePersonCard, today: Date = new Date()): string {
	const birth = parseLifeDate(card.birthDate || card.birthYear);
	const death = parseLifeDate(card.deathDate || card.deathYear);
	if (!birth && (card.isLiving || !death)) return '';
	const full = formatLifeLabel(card, today);
	const parts = full.split(' · ');
	const age = parts.length > 1 ? parts[parts.length - 1].replace(/ anos?$/, '') : '';
	const suffix = age ? ' (' + age + ')' : '';
	if (card.isLiving) return String(birth!.year) + suffix;
	if (birth && death) return String(birth.year) + '–' + String(death.year) + suffix;
	if (birth) return String(birth.year) + ' – ?';
	return '† ' + String(death!.year);
}

export function formatPedigreeDates(card: HeritagePersonCard, generation: number): string[] {
	if (generation >= 4) return [];
	const label = formatTreeCardLifeLabel(card);
	return label ? [label] : [];
}

/** Fixed date slots keep every card in the same generation aligned. */
export function pedigreeDateSlots(card: HeritagePersonCard, generation: number): string[] {
	if (generation >= 4) return [];
	const lines = formatPedigreeDates(card, generation);
	if (generation === 0 || generation === 3) return [lines[0] ?? ''];
	return [lines[0] ?? '', ''];
}

/** Countdown to the next birthday, using calendar days rather than elapsed hours. */
export function birthdayCountdown(value: string | number | null | undefined, today: Date = new Date()): string {
	const raw = String(value ?? '').trim();
	if (!raw) return '';
	const isoDay = raw.match(/^--(\d{2})-(\d{2})$/);
	const brDay = raw.match(/^(\d{1,2})[/.-](\d{1,2})$/);
	let date: LifeDate | null;
	let knownYear = true;
	if (isoDay || brDay) {
		const month = Number(isoDay ? isoDay[1] : brDay![2]);
		const day = Number(isoDay ? isoDay[2] : brDay![1]);
		date = parseLifeDate('2000-' + pad(month) + '-' + pad(day));
		knownYear = false;
	} else {
		date = parseLifeDate(raw);
	}
	if (!date || date.month === null || date.day === null || date.uncertainBound) return '';

	const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
	if (knownYear && Date.UTC(date.year, date.month - 1, date.day) > start) return '';

	const occurrence = (year: number): number => {
		const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
		const day = date!.month === 2 && date!.day === 29 && !leap ? 28 : date!.day!;
		return Date.UTC(year, date!.month! - 1, day);
	};
	let year = today.getFullYear();
	let next = occurrence(year);
	if (next < start) {
		year++;
		next = occurrence(year);
	}
	const days = Math.round((next - start) / 86400000);
	if (days >= 90) return '';
	if (days === 0) return 'Hoje é aniversário! 🎂';
	if (days === 1) return 'Amanhã é aniversário';
	const age = knownYear ? year - date.year : null;
	const suffix = age !== null && age > 0 ? ' (' + String(age) + (age === 1 ? ' ano)' : ' anos)') : '';
	if (days < 30) {
		const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
		const nextDate = new Date(next);
		const when = weekdays[nextDate.getUTCDay()] + ', ' + pad(nextDate.getUTCDate()) + '/' + pad(nextDate.getUTCMonth() + 1);
		return 'Faltam ' + String(days) + ' dias · ' + when + suffix;
	}
	return 'Faltam ' + String(days) + ' dias para o aniversário' + suffix;
}
