import { foldSearchText } from '../../../utils/search-normalize';

export interface HeritageSearchPerson {
	crId: string;
	name: string;
	birthDate?: string | null;
	deathDate?: string | null;
	nickname?: string | string[] | null;
	cr_living?: boolean;
	sex?: string | null;
}

export interface HeritageSearchController {
	getPeople(): HeritageSearchPerson[];
	getAvatarUrl?(crId: string): string | null;
	select(crId: string): void;
	selectSearchResult?(crId: string): void;
	back(): void;
	canGoBack(): boolean;
	goToDefault(): void;
	hasDefault(): boolean;
	getDefault?(): string | null;
}

function year(value: string | number | null | undefined): string | null {
	if (value === undefined || value === null || value === '') return null;
	return String(value).match(/(\d{3,4})/)?.[1] ?? null;
}

export function heritageSearchYears(person: HeritageSearchPerson): string {
	const birth = year(person.birthDate);
	const death = year(person.deathDate);
	if (birth && death) return `${birth} - ${death}`;
	if (birth) return birth;
	if (death) return `? - ${death}`;
	return '';
}

/** Accent- and case-insensitive search. Every word of the query must match. */
export function searchHeritagePeople(
	people: HeritageSearchPerson[],
	query: string,
	limit = 8
): HeritageSearchPerson[] {
	const q = foldSearchText(query).trim().replace(/\s+/g, ' ');
	if (!q) return [];
	const tokens = q.split(' ');
	const results: Array<{ person: HeritageSearchPerson; rank: number }> = [];
	for (const person of people) {
		const name = foldSearchText(String(person.name ?? ''));
		const nickname = Array.isArray(person.nickname) ? person.nickname.join(' ') : String(person.nickname ?? '');
		const haystack = name + ' ' + foldSearchText(nickname);
		if (!tokens.every(token => haystack.includes(token))) continue;
		let rank = 3;
		if (name === q) rank = 0;
		else if (name.startsWith(q)) rank = 1;
		else if (name.split(/\s+/).some(word => word.startsWith(tokens[0]))) rank = 2;
		results.push({ person, rank });
	}
	results.sort((a, b) => a.rank - b.rank || a.person.name.localeCompare(b.person.name, 'pt'));
	return results.slice(0, limit).map(r => r.person);
}

export function defaultHeritageRoot(
	configured: string | null | undefined,
	exists: (crId: string) => boolean
): string | null {
	const preferred = configured?.trim();
	if (preferred && exists(preferred)) return preferred;
	if (exists('eduardo-de-cesaro')) return 'eduardo-de-cesaro';
	return preferred || null;
}

/** Root history shared across re-renders of one heritage view. */
export class HeritageNavigator implements HeritageSearchController {
	private history: string[] = [];

	constructor(private readonly options: {
		getPeople(): HeritageSearchPerson[];
		getAvatarUrl?(crId: string): string | null;
		getCurrent(): string | null;
		setCurrent(crId: string, center: boolean): void;
		getDefault(): string | null;
		onSearchSelect?(crId: string): void;
	}) {}

	getPeople(): HeritageSearchPerson[] {
		return this.options.getPeople();
	}

	getAvatarUrl(crId: string): string | null {
		return this.options.getAvatarUrl?.(crId) ?? null;
	}

	/** Navigate to a person and remember the previous root. */
	navigate(crId: string, center = false): void {
		const current = this.options.getCurrent();
		if (current && current !== crId) {
			this.history.push(current);
			if (this.history.length > 100) this.history.shift();
		}
		this.options.setCurrent(crId, center);
	}

	select(crId: string): void {
		this.navigate(crId, true);
	}

	selectSearchResult(crId: string): void {
		this.select(crId);
		this.options.onSearchSelect?.(crId);
	}

	back(): void {
		const current = this.options.getCurrent();
		while (this.history.length > 0) {
			const previous = this.history.pop()!;
			if (previous !== current) {
				this.options.setCurrent(previous, true);
				return;
			}
		}
	}

	canGoBack(): boolean {
		return this.history.length > 0;
	}

	goToDefault(): void {
		const id = this.options.getDefault();
		if (id) this.navigate(id, true);
	}

	hasDefault(): boolean {
		return !!this.options.getDefault();
	}

	getDefault(): string | null {
		return this.options.getDefault();
	}
}
