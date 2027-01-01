/** Portuguese kinship label of a person relative to the default root. */

export interface KinshipPerson {
	crId: string;
	name?: string;
	sex?: string | null;
	fatherCrId?: string | null;
	motherCrId?: string | null;
	parentCrIds?: string[];
	spouseCrIds?: string[];
	childrenCrIds?: string[];
}

interface Step {
	id: string;
	kind: 'father' | 'mother' | 'parent' | 'child' | 'spouse';
}

function sexOf(person: KinshipPerson | undefined): 'M' | 'F' | 'U' {
	const value = String(person?.sex ?? '').trim().toLowerCase();
	if (value === 'm' || value === 'male' || value === 'masculino') return 'M';
	if (value === 'f' || value === 'female' || value === 'feminino') return 'F';
	return 'U';
}

function gendered(person: KinshipPerson | undefined, male: string, female: string, unknown?: string): string {
	const sex = sexOf(person);
	if (sex === 'F') return female;
	if (sex === 'M') return male;
	return unknown ?? male;
}

function parentsOf(person: KinshipPerson): Array<{ id: string; kind: Step['kind'] }> {
	const out: Array<{ id: string; kind: Step['kind'] }> = [];
	if (person.fatherCrId) out.push({ id: person.fatherCrId, kind: 'father' });
	if (person.motherCrId) out.push({ id: person.motherCrId, kind: 'mother' });
	for (const id of person.parentCrIds ?? []) {
		if (id && !out.some(item => item.id === id)) out.push({ id, kind: 'parent' });
	}
	return out;
}

function childrenOf(people: Map<string, KinshipPerson>, person: KinshipPerson): string[] {
	const ids = new Set<string>();
	for (const id of person.childrenCrIds ?? []) if (id) ids.add(id);
	for (const other of people.values()) {
		if (other.fatherCrId === person.crId || other.motherCrId === person.crId || (other.parentCrIds ?? []).includes(person.crId)) {
			ids.add(other.crId);
		}
	}
	return [...ids];
}

function findPath(people: Map<string, KinshipPerson>, fromId: string, toId: string): Step[] | null {
	if (fromId === toId) return [];
	const queue: Array<{ id: string; path: Step[] }> = [{ id: fromId, path: [] }];
	const seen = new Set<string>([fromId]);
	while (queue.length > 0) {
		const current = queue.shift()!;
		const person = people.get(current.id);
		if (!person) continue;
		const next: Step[] = [];
		for (const parent of parentsOf(person)) next.push({ id: parent.id, kind: parent.kind });
		for (const child of childrenOf(people, person)) next.push({ id: child, kind: 'child' });
		for (const spouse of person.spouseCrIds ?? []) if (spouse) next.push({ id: spouse, kind: 'spouse' });
		for (const step of next) {
			if (!people.has(step.id) || seen.has(step.id)) continue;
			const path = [...current.path, step];
			if (step.id === toId) return path;
			seen.add(step.id);
			queue.push({ id: step.id, path });
		}
	}
	return null;
}

function sideWord(path: Step[], feminine: boolean): string {
	const firstUp = path.find(step => step.kind === 'father' || step.kind === 'mother' || step.kind === 'parent');
	if (!firstUp || firstUp.kind === 'parent') return '';
	if (firstUp.kind === 'father') return feminine ? ' paterna' : ' paterno';
	return feminine ? ' materna' : ' materno';
}

function ancestorLabel(person: KinshipPerson, generations: number, path: Step[]): string {
	const female = sexOf(person) === 'F';
	if (generations === 1) return gendered(person, 'Pai', 'Mãe');
	const side = sideWord(path, female);
	if (generations === 2) return gendered(person, 'Avô', 'Avó') + side;
	if (generations === 3) return gendered(person, 'Bisavô', 'Bisavó') + side;
	if (generations === 4) return gendered(person, 'Trisavô', 'Trisavó') + side;
	const order = String(generations - 1) + (female ? 'ª' : 'º');
	return order + ' ' + gendered(person, 'avô', 'avó') + side;
}

function descendantLabel(person: KinshipPerson, generations: number): string {
	if (generations === 1) return gendered(person, 'Filho', 'Filha');
	if (generations === 2) return gendered(person, 'Neto', 'Neta');
	if (generations === 3) return gendered(person, 'Bisneto', 'Bisneta');
	if (generations === 4) return gendered(person, 'Trineto', 'Trineta');
	return gendered(person, 'Descendente', 'Descendente');
}

function ordinal(n: number): string {
	return String(n) + 'º';
}

export function kinshipLabel(
	peopleList: KinshipPerson[],
	rootId: string | null | undefined,
	personId: string
): string | null {
	if (!rootId || !personId) return null;
	const people = new Map(peopleList.map(person => [person.crId, person]));
	const root = people.get(rootId);
	const person = people.get(personId);
	if (!root || !person) return null;
	if (rootId === personId) return null;
	const path = findPath(people, rootId, personId);
	if (!path || path.length === 0) return null;

	const spouseIndexes = path.map((step, index) => step.kind === 'spouse' ? index : -1).filter(index => index >= 0);
	const ups = path.filter(step => step.kind === 'father' || step.kind === 'mother' || step.kind === 'parent').length;
	const downs = path.filter(step => step.kind === 'child').length;

	if (spouseIndexes.length > 0) {
		if (path.length === 1 && path[0].kind === 'spouse') return gendered(person, 'Marido', 'Esposa', 'Cônjuge');
		// Parent's spouse who is not a parent.
		if (ups === 1 && downs === 0) return gendered(person, 'Padrasto', 'Madrasta');
		// Spouse's parent.
		if (path[0]?.kind === 'spouse' && ups === 1 && downs === 0) return gendered(person, 'Sogro', 'Sogra');
		if (spouseIndexes.length === 1 && path[0]?.kind === 'spouse' && ups === 1) return gendered(person, 'Sogro', 'Sogra');
		// Child's spouse.
		if (downs === 1 && ups === 0) return gendered(person, 'Genro', 'Nora');
		// Sibling's spouse or spouse's sibling.
		if (ups === 1 && downs === 1) return gendered(person, 'Cunhado', 'Cunhada');
		if (path.some(step => step.kind === 'spouse') && ups === 0 && downs === 1) return gendered(person, 'Enteado', 'Enteada');
		return gendered(person, 'Parente por casamento', 'Parente por casamento');
	}

	if (ups > 0 && downs === 0) return ancestorLabel(person, ups, path);
	if (downs > 0 && ups === 0) return descendantLabel(person, downs);
	if (ups === 1 && downs === 1) {
		const rootParents = new Set(parentsOf(root).map(item => item.id));
		const personParents = parentsOf(person).map(item => item.id);
		const shared = personParents.filter(id => rootParents.has(id));
		if (shared.length === 1 && (rootParents.size > 1 || personParents.length > 1)) {
			const sharedPerson = people.get(shared[0]);
			const viaFather = sharedPerson?.sex === 'M' || root.fatherCrId === shared[0] || person.fatherCrId === shared[0];
			const side = viaFather ? 'pai' : 'mãe';
			return gendered(person, 'Meio-irmão', 'Meio-irmã') + ' por parte de ' + side;
		}
		return gendered(person, 'Irmão', 'Irmã');
	}
	if (ups === 2 && downs === 1) return gendered(person, 'Tio', 'Tia') + sideWord(path, sexOf(person) === 'F');
	if (ups === 1 && downs === 2) return gendered(person, 'Sobrinho', 'Sobrinha');
	if (ups > 2 && downs === 1) {
		const greats = ups - 2;
		const female = sexOf(person) === 'F';
		const base = greats === 1
			? gendered(person, 'Tio-avô', 'Tia-avó')
			: gendered(person, 'Tio-bisavô', 'Tia-bisavó');
		return base + sideWord(path, female);
	}
	if (ups === 1 && downs > 2) {
		return gendered(person, 'Sobrinho-neto', 'Sobrinha-neta');
	}
	if (ups > 1 && downs > 1) {
		const degree = Math.min(ups, downs) - 1;
		const removal = Math.abs(ups - downs);
		const base = gendered(person, 'Primo', 'Prima') + ' de ' + ordinal(degree) + ' grau';
		if (removal === 0) return base;
		return base + ', ' + String(removal) + (removal === 1 ? ' vez removido' : ' vezes removido');
	}
	return null;
}
