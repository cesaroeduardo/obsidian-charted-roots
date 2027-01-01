/** Oldest to youngest. Missing dates go last and keep their original order. */

export interface BirthOrderPerson {
	birthDate?: string | null;
	birthYear?: string | null;
}

function birthParts(person: BirthOrderPerson): { year: number; month: number; day: number } | null {
	const raw = String(person.birthDate || person.birthYear || '').trim();
	if (!raw) return null;
	const iso = raw.match(/(\d{3,4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/);
	const br = raw.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{3,4})/);
	if (br && !/^\d{3,4}/.test(raw.replace(/^(?:c\.|ca\.?|circa|abt|about)\s*/i, ''))) {
		return { year: Number(br[3]), month: Number(br[2]), day: Number(br[1]) };
	}
	if (!iso) return null;
	return {
		year: Number(iso[1]),
		month: iso[2] ? Number(iso[2]) : 0,
		day: iso[3] ? Number(iso[3]) : 0,
	};
}

export function compareBirthOrder(a: BirthOrderPerson, b: BirthOrderPerson): number {
	const pa = birthParts(a);
	const pb = birthParts(b);
	if (!pa && !pb) return 0;
	if (!pa) return 1;
	if (!pb) return -1;
	return pa.year - pb.year || pa.month - pb.month || pa.day - pb.day;
}

export function sortByBirthOrder<T extends BirthOrderPerson>(people: T[]): T[] {
	return people
		.map((person, index) => ({ person, index }))
		.sort((a, b) => compareBirthOrder(a.person, b.person) || a.index - b.index)
		.map(item => item.person);
}
