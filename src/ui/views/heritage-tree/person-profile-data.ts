/**
 * Data for the Instagram-style person profile shown in the right sidebar.
 * Only facts present in the note or the family graph are included.
 */

import type { PersonNode } from '../../../core/family-graph';
import type { ProfileDocument } from './person-profile-documents';
import { parseSocialLinks, type ProfileSocialLink } from './person-profile-social';
import { birthdayCountdown, formatLifeLabel, presumedDeceasedByAge } from './heritage-dates';
import { lifeStateOf } from '../../../calendar/birthday-data';
import { avatarInitials } from './heritage-avatar';
import { sortByBirthOrder } from './heritage-birth-order';
import { normalizeHeritageSex } from './heritage-sex';
import { kinshipLabel } from './heritage-kinship';
import type { HeritagePersonCard } from './types';

export interface ProfileRelative {
	crId: string;
	name: string;
	initials: string;
	avatarUrl: string | null;
	sex?: string | null;
}

export interface ProfileUnion {
	partner: ProfileRelative;
	typeLabel: string;
	dates: string;
	children: ProfileRelative[];
}

export interface ProfileCounter {
	value: number;
	label: string;
}

export interface ProfileTimelineEvent {
	title: string;
	date: string;
	place: string;
	description: string;
}

export interface ProfileTask {
	text: string;
	done: boolean;
	lineIndex?: number;
	raw?: string;
}

export interface ProfileMiniTree {
	paternalGrandparents: ProfileRelative[];
	maternalGrandparents: ProfileRelative[];
	father: ProfileRelative | null;
	mother: ProfileRelative | null;
	otherParents: ProfileRelative[];
	person: ProfileRelative;
	children: ProfileRelative[];
}

export interface PersonProfileData {
	crId: string;
	name: string;
	nicknames: string[];
	initials: string;
	avatarUrl: string | null;
	sex?: string | null;
	counters: ProfileCounter[];
	lifeLabel: string;
	birthdayCountdown?: string;
	birthPlace: string;
	deathPlace: string;
	additionalPlaces?: Array<{ label: string; place: string }>;
	occupation: string;
	sideLabel: string;
	instagram: { handle: string; url: string } | null;
	socialLinks?: ProfileSocialLink[];
	parents: ProfileRelative[];
	spouses: ProfileRelative[];
	unions: ProfileUnion[];
	siblings: ProfileRelative[];
	children: ProfileRelative[];
	miniTree: ProfileMiniTree;
	timeline: ProfileTimelineEvent[];
	sources: string[];
	tasks: ProfileTask[];
	documents?: ProfileDocument[];
	filePath: string;
	kinshipLabel?: string | null;
	kinshipAffinity?: boolean;
}

export interface ProfileGraph {
	ensureCacheLoaded(): void;
	getPersonByCrId(crId: string): PersonNode | undefined;
	getAllPeople(): PersonNode[];
}

export function textValue(value: unknown): string {
	if (value === undefined || value === null) return '';
	if (Array.isArray(value)) {
		return value.map(textValue).filter(Boolean).join(', ');
	}
	if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
		return String(value).trim();
	}
	return '';
}

export function listValue(value: unknown): string[] {
	if (value === undefined || value === null || value === '') return [];
	const items = Array.isArray(value) ? value : [value];
	return items.map(textValue).filter(Boolean);
}

function stripFrontmatter(markdown: string): string {
	if (!markdown.startsWith('---')) return markdown;
	const end = markdown.indexOf('\n---', 3);
	if (end < 0) return markdown;
	const after = markdown.indexOf('\n', end + 1);
	return after < 0 ? '' : markdown.slice(after + 1);
}

function sectionBody(markdown: string, heading: string): string {
	const body = stripFrontmatter(markdown);
	const lines = body.split('\n');
	const start = lines.findIndex(line => line.trim().toLowerCase() === '## ' + heading.toLowerCase());
	if (start < 0) return '';
	const collected: string[] = [];
	for (let i = start + 1; i < lines.length; i++) {
		if (/^##\s+/.test(lines[i]) && !/^###\s+/.test(lines[i])) break;
		collected.push(lines[i]);
	}
	return collected.join('\n');
}

export function plainText(value: string): string {
	return value
		.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
		.replace(/\[\[([^\]]+)\]\]/g, '$1')
		.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
		.replace(/[*_]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function isPlaceholder(text: string): boolean {
	const clean = text.trim();
	if (!clean) return true;
	if (/^\*.*\*$/.test(clean)) return true;
	if (/^arraste /i.test(clean)) return true;
	return false;
}

function formatTimelineDate(value: string): string {
	const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
	if (iso) return iso[3] + '/' + iso[2] + '/' + iso[1];
	return value;
}

export function parseTimeline(markdown: string): ProfileTimelineEvent[] {
	const section = sectionBody(markdown, 'Linha do tempo');
	if (!section.trim()) return [];
	const events: ProfileTimelineEvent[] = [];
	let current: ProfileTimelineEvent | null = null;
	const push = () => {
		if (!current) return;
		if (current.date || current.place || current.description) events.push(current);
		current = null;
	};
	for (const raw of section.split('\n')) {
		const line = raw.trim();
		const heading = line.match(/^###\s+(.+)$/);
		if (heading) {
			push();
			current = { title: heading[1].trim(), date: '', place: '', description: '' };
			continue;
		}
		if (!current) continue;
		const field = line.match(/^[-*]\s+\*\*(Data|Local|Descrição|Descricao):\*\*\s*(.*)$/i);
		if (!field) continue;
		const value = plainText(field[2]);
		if (!value || isPlaceholder(field[2].trim())) continue;
		const key = field[1].toLowerCase();
		if (key === 'data') current.date = formatTimelineDate(value);
		else if (key === 'local') current.place = value;
		else current.description = value;
	}
	push();
	return events;
}

export function parseSources(markdown: string): string[] {
	const section = sectionBody(markdown, 'Fontes');
	const sources: string[] = [];
	for (const raw of section.split('\n')) {
		const line = raw.trim();
		const item = line.match(/^[-*]\s+(.*)$/);
		if (!item) continue;
		if (isPlaceholder(item[1])) continue;
		const text = plainText(item[1]);
		if (text) sources.push(text);
	}
	return sources;
}

export function parseTasks(markdown: string): ProfileTask[] {
	const lines = markdown.split('\n');
	let bodyStart = 0;
	if (markdown.startsWith('---')) {
		const end = markdown.indexOf('\n---', 3);
		if (end >= 0) {
			const after = markdown.indexOf('\n', end + 1);
			if (after < 0) return [];
			bodyStart = markdown.slice(0, after + 1).split('\n').length - 1;
		}
	}
	let start = -1;
	for (let i = bodyStart; i < lines.length; i++) {
		if (lines[i].trim().toLowerCase() === '## pendências') {
			start = i;
			break;
		}
	}
	if (start < 0) return [];
	const tasks: ProfileTask[] = [];
	for (let i = start + 1; i < lines.length; i++) {
		const raw = lines[i];
		if (/^##\s+/.test(raw) && !/^###\s+/.test(raw)) break;
		const item = raw.trim().match(/^[-*]\s+\[([ xX])\]\s+(.*)$/);
		if (!item) continue;
		const text = plainText(item[2]);
		if (!text) continue;
		tasks.push({ text, done: item[1].toLowerCase() === 'x', lineIndex: i, raw });
	}
	return tasks;
}

/** Change only the checkbox character of the matching task in the latest note. */
export function setProfileTaskDone(markdown: string, task: ProfileTask, done: boolean): string | null {
	const tasks = parseTasks(markdown);
	let target = tasks.find(item => item.lineIndex === task.lineIndex && item.raw === task.raw);
	if (!target) {
		const matches = tasks.filter(item => task.raw !== undefined && item.raw === task.raw);
		if (matches.length !== 1) return null;
		target = matches[0];
	}
	if (target.lineIndex === undefined) return null;
	const lines = markdown.split('\n');
	lines[target.lineIndex] = lines[target.lineIndex].replace(
		/^(\s*[-*]\s+)\[([ xX])\]/,
		(_match, prefix: string) => prefix + (done ? '[x]' : '[ ]')
	);
	return lines.join('\n');
}

export function parseInstagram(markdown: string): { handle: string; url: string } | null {
	const body = stripFrontmatter(markdown);
	const linked = body.match(/\[([^\]]+)\]\((https?:\/\/(?:www\.)?instagram\.com\/[^)\s]+)\)/i);
	if (linked) {
		const url = linked[2].replace(/\/?$/, '/');
		const handle = linked[1].replace(/^@/, '').trim() || url.split('/').filter(Boolean).pop() || '';
		if (handle) return { handle, url };
	}
	const bare = body.match(/https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]+)/i);
	if (bare) {
		return { handle: bare[1], url: 'https://www.instagram.com/' + bare[1] + '/' };
	}
	return null;
}

export function sideLabel(value: unknown): string {
	const sides = listValue(value).map((s: string) => s.toLowerCase());
	const paternal = sides.some((s: string) => s.includes('patern'));
	const maternal = sides.some((s: string) => s.includes('matern'));
	if (paternal && maternal) return 'Lado paterno e materno';
	if (paternal) return 'Lado paterno';
	if (maternal) return 'Lado materno';
	return '';
}

function profileCombinedKinship(graph: ProfileGraph, rootCrId: string | null | undefined, person: PersonNode, value: unknown): string | null {
	const kinship = profileKinship(graph, rootCrId, person.crId);
	if (!rootCrId || rootCrId === person.crId) return kinship;
	const root = graph.getPersonByCrId(rootCrId);
	if (!root) return kinship;

	const people = graph.getAllPeople();
	const parents = new Map<string, Set<string>>();
	const addParent = (child: string, parent: string): void => {
		if (!parents.has(child)) parents.set(child, new Set<string>());
		parents.get(child)!.add(parent);
	};
	for (const item of people) {
		for (const parent of parentIds(item)) addParent(item.crId, parent);
		for (const child of item.childrenCrIds ?? []) addParent(child, item.crId);
	}
	const rootParents = parents.get(root.crId) ?? new Set<string>();
	if (rootParents.has(person.crId)) return kinship;
	if ([...(parents.get(person.crId) ?? [])].some(id => rootParents.has(id))) return kinship;
	if ((root.spouseCrIds ?? []).includes(person.crId) || (person.spouseCrIds ?? []).includes(root.crId)) return kinship;

	const seen = new Set<string>();
	const queue = [person.crId];
	while (queue.length > 0) {
		const id = queue.pop()!;
		if (seen.has(id)) continue;
		seen.add(id);
		for (const parent of parents.get(id) ?? []) {
			if (parent === root.crId) return kinship;
			queue.push(parent);
		}
	}

	const simple = kinshipLabel(people, rootCrId, person.crId) || '';
	if (/^(Pai|Mãe|Você|Irmão|Irmã|Meio-irm|Filho|Filha|Neto|Neta|Bisneto|Bisneta|Trineto|Trineta|Descendente|Marido|Esposa|Cônjuge)/i.test(simple)) return kinship;
	if (/(?:^|\s)(?:patern[oa]|matern[oa])(?:\s|,|$)/i.test(simple)) return kinship;

	const side = sideLabel(value);
	if (!side) return kinship;
	if (!kinship) return side;

	const oneSide = side === 'Lado paterno' ? 'patern' : side === 'Lado materno' ? 'matern' : '';
	if (oneSide && /^(Tio|Tia|Sobrinho|Sobrinha|Primo|Prima|Avô|Avó|Bisavô|Bisavó|Trisavô|Trisavó)(?: de \d+º grau)?$/i.test(simple)) {
		const sex = normalizeHeritageSex(person.sex);
		const feminine = sex === 'F' || (sex !== 'M' && /^(Tia|Sobrinha|Prima|Avó|Bisavó|Trisavó)/i.test(simple));
		const suffix = oneSide + (feminine ? 'a' : 'o');
		const match = kinship.match(/^(.*?)( de \d+º grau)$/i);
		return match ? match[1] + ' ' + suffix + match[2] : kinship + ' ' + suffix;
	}
	return kinship + ' · ' + side;
}

function parentIds(person: PersonNode): string[] {
	const ids: string[] = [];
	for (const id of [person.fatherCrId, person.motherCrId, ...(person.parentCrIds ?? [])]) {
		if (id && !ids.includes(id)) ids.push(id);
	}
	return ids;
}

function uniquePeople(graph: ProfileGraph, ids: string[]): PersonNode[] {
	const seen = new Set<string>();
	const people: PersonNode[] = [];
	for (const id of ids) {
		if (!id || seen.has(id)) continue;
		const person = graph.getPersonByCrId(id);
		if (!person) continue;
		seen.add(id);
		people.push(person);
	}
	return people;
}


function parentsOf(graph: ProfileGraph, person: PersonNode | undefined): { father: PersonNode | null; mother: PersonNode | null; others: PersonNode[] } {
	if (!person) return { father: null, mother: null, others: [] };
	const father = person.fatherCrId ? graph.getPersonByCrId(person.fatherCrId) ?? null : null;
	const mother = person.motherCrId ? graph.getPersonByCrId(person.motherCrId) ?? null : null;
	const others = uniquePeople(graph, person.parentCrIds ?? []).filter(item =>
		item.crId !== father?.crId && item.crId !== mother?.crId
	);
	return { father, mother, others };
}


function sortCoupleBySex<T extends { sex?: string | null }>(people: T[]): T[] {
	const rank = (sex: string | null | undefined) => {
		const normalized = normalizeHeritageSex(sex);
		if (normalized === 'M') return 0;
		if (normalized === 'F') return 2;
		return 1;
	};
	return people
		.map((person, index) => ({ person, index }))
		.sort((a, b) => rank(a.person.sex) - rank(b.person.sex) || a.index - b.index)
		.map(item => item.person);
}

function siblingsOf(graph: ProfileGraph, person: PersonNode): PersonNode[] {
	const ids: string[] = [];
	for (const parentId of parentIds(person)) {
		const parent = graph.getPersonByCrId(parentId);
		if (!parent) continue;
		for (const childId of parent.childrenCrIds ?? []) {
			if (childId !== person.crId && !ids.includes(childId)) ids.push(childId);
		}
	}
	for (const other of graph.getAllPeople()) {
		if (other.crId === person.crId) continue;
		const shared = parentIds(other).some(id => parentIds(person).includes(id));
		if (shared && !ids.includes(other.crId)) ids.push(other.crId);
	}
	return uniquePeople(graph, ids);
}

function grandchildrenCount(graph: ProfileGraph, person: PersonNode): number {
	const ids = new Set<string>();
	for (const child of uniquePeople(graph, person.childrenCrIds ?? [])) {
		for (const grandchild of child.childrenCrIds ?? []) {
			if (grandchild !== person.crId) ids.add(grandchild);
		}
	}
	return ids.size;
}

function isLiving(person: PersonNode, status: string): boolean {
	if (person.deathDate) return false;
	const normalized = status.toLowerCase();
	if (normalized === 'falecido' || normalized === 'falecida') return false;
	if (person.cr_living === false) return false;
	if (presumedDeceasedByAge(person.birthDate ?? null, person.deathDate ?? null)) return false;
	return true;
}

function yearOf(value: string | undefined): string | null {
	if (!value) return null;
	const match = String(value).match(/(\d{3,4})/);
	return match ? match[1] : null;
}

export function lifeLabelForPerson(person: PersonNode, status: string, today?: Date): string {
	const card = {
		birthYear: yearOf(person.birthDate),
		deathYear: yearOf(person.deathDate),
		birthDate: person.birthDate ?? null,
		deathDate: person.deathDate ?? null,
		isLiving: isLiving(person, status),
	} as HeritagePersonCard;
	return formatLifeLabel(card, today);
}


function profileKinship(graph: ProfileGraph, rootCrId: string | null | undefined, crId: string): string | null {
	if (!rootCrId) return null;
	if (rootCrId === crId) return 'Você';
	const label = kinshipLabel(graph.getAllPeople(), rootCrId, crId);
	if (!label) return null;
	const feminine = /^(Mãe|Avó|Bisavó|Trisavó|Filha|Neta|Bisneta|Trineta|Irmã|Tia|Sobrinha|Prima|Esposa|Madrasta|Nora|Cunhada|Sogra|Enteada)/.test(label);
	return (feminine ? 'Sua ' : 'Seu ') + label.charAt(0).toLowerCase() + label.slice(1);
}


function unionTypeLabel(status?: string, type?: string): string {
	const raw = String(status || type || '').toLowerCase();
	if (raw === 'divorced' || raw === 'divorciado' || raw === 'divorciada') return 'Divorciado';
	if (raw === 'separated' || raw === 'separado' || raw === 'separada') return 'Separado';
	if (raw === 'widowed' || raw === 'viuvo' || raw === 'viúvo' || raw === 'viuva' || raw === 'viúva') return 'Viúvo';
	if (raw === 'annulled') return 'Anulado';
	if (raw === 'current' || raw === 'casado' || raw === 'casada') return 'Casado';
	if (type) return String(type);
	return '';
}

export function buildPersonProfile(options: {
	graph: ProfileGraph;
	crId: string;
	frontmatter?: Record<string, unknown> | null;
	markdown?: string;
	avatarUrl?: (person: PersonNode) => string | null;
	today?: Date;
	rootCrId?: string | null;
}): PersonProfileData | null {
	const { graph, crId } = options;
	graph.ensureCacheLoaded();
	const person = graph.getPersonByCrId(crId);
	if (!person) return null;
	const fm = options.frontmatter ?? {};
	const markdown = options.markdown ?? '';
	const name = textValue(fm.name) || person.name;
	const nicknames = listValue(fm.apelido ?? person.nickname)
		.filter(nick => nick.toLowerCase() !== name.toLowerCase());

	const relative = (item: PersonNode): ProfileRelative => ({
		crId: item.crId,
		name: item.name,
		initials: avatarInitials(item.name),
		avatarUrl: options.avatarUrl?.(item) ?? null,
		sex: item.sex ?? null,
	});

	const parents = sortCoupleBySex(uniquePeople(graph, parentIds(person))).map(relative);
	const spouses = sortCoupleBySex(uniquePeople(graph, person.spouseCrIds ?? [])).map(relative);
	const unionSource: Array<{ personId: string; marriageDate?: string; divorceDate?: string; marriageStatus?: string; marriageType?: string }> = person.spouses && person.spouses.length > 0
		? person.spouses
		: (person.spouseCrIds ?? []).map(id => ({ personId: id }));
	const unions: ProfileUnion[] = [];
	for (const union of unionSource) {
		const partner = graph.getPersonByCrId(union.personId);
		if (!partner) continue;
		const kids = uniquePeople(graph, person.childrenCrIds ?? []).filter(child =>
			child.fatherCrId === partner.crId || child.motherCrId === partner.crId ||
			(partner.childrenCrIds ?? []).includes(child.crId)
		);
		const dates = [union.marriageDate, union.divorceDate].filter(Boolean).join(' – ');
		unions.push({
			partner: relative(partner),
			typeLabel: unionTypeLabel(union.marriageStatus, union.marriageType),
			dates,
			children: sortByBirthOrder(kids).map(relative),
		});
	}
	const siblings = sortByBirthOrder(siblingsOf(graph, person)).map(relative);
	const children = sortByBirthOrder(uniquePeople(graph, person.childrenCrIds ?? [])).map(relative);
	const grandchildren = grandchildrenCount(graph, person);

	const counters: ProfileCounter[] = [
		{ value: children.length, label: children.length === 1 ? 'Filho' : 'Filhos' },
		{ value: siblings.length, label: siblings.length === 1 ? 'Irmão' : 'Irmãos' },
	];
	if (grandchildren > 0) {
		counters.push({ value: grandchildren, label: grandchildren === 1 ? 'Neto' : 'Netos' });
	}

	const status = textValue(fm.status);
	const fatherNode = person.fatherCrId ? graph.getPersonByCrId(person.fatherCrId) : undefined;
	const motherNode = person.motherCrId ? graph.getPersonByCrId(person.motherCrId) : undefined;
	const paternal = parentsOf(graph, fatherNode);
	const maternal = parentsOf(graph, motherNode);
	const own = parentsOf(graph, person);
	const miniTree: ProfileMiniTree = {
		paternalGrandparents: [paternal.father, paternal.mother].filter((item): item is PersonNode => !!item).map(relative),
		maternalGrandparents: [maternal.father, maternal.mother].filter((item): item is PersonNode => !!item).map(relative),
		father: own.father ? relative(own.father) : null,
		mother: own.mother ? relative(own.mother) : null,
		otherParents: own.others.map(relative),
		person: relative(person),
		children,
	};
	const instagram = parseInstagram(markdown);
	const socialLinks = parseSocialLinks(fm, markdown);
	if (instagram && !socialLinks.some(link => link.network === 'instagram')) {
		socialLinks.unshift({
			network: 'instagram',
			label: 'Instagram',
			url: instagram.url,
			tooltip: '@' + instagram.handle,
		});
	}

	return {
		crId: person.crId,
		name,
		nicknames,
		initials: avatarInitials(name),
		avatarUrl: options.avatarUrl?.(person) ?? null,
		sex: person.sex ?? null,
		counters,
		lifeLabel: lifeLabelForPerson(person, status, options.today),
		birthdayCountdown: !textValue(fm.falecimento) && lifeStateOf(
			{ ...person, birthDate: textValue(fm.nascimento) || person.birthDate },
			status,
			options.today ?? new Date()
		) === 'living'
			? birthdayCountdown(textValue(fm.nascimento) || person.birthDate, options.today ?? new Date())
			: '',
		birthPlace: textValue(fm.local_nascimento) || textValue(person.birthPlace),
		deathPlace: textValue(fm.local_falecimento) || textValue(person.deathPlace),
		additionalPlaces: [
			{ label: 'Falecimento', place: textValue(fm.local_falecimento) || textValue(person.deathPlace) },
			{ label: 'Sepultamento', place: textValue(fm.local_sepultamento) },
			{ label: 'Casamento', place: textValue(fm.local_casamento) },
			{ label: 'Batismo', place: textValue(fm.local_batismo) },
			{ label: 'Cidade', place: textValue(fm.cidade) },
		].filter(item => item.place && !parseTimeline(markdown).some(event =>
			event.place === item.place && event.title.toLowerCase().includes(item.label.toLowerCase())
		)),
		occupation: textValue(fm.profissao) || textValue(person.occupation),
		sideLabel: sideLabel(fm.lado),
		instagram,
		socialLinks,
		parents,
		spouses,
		unions,
		siblings,
		children,
		miniTree,
		timeline: parseTimeline(markdown),
		sources: parseSources(markdown),
		tasks: parseTasks(markdown),
		filePath: person.file?.path ?? '',
		kinshipLabel: profileCombinedKinship(graph, options.rootCrId, person, fm.lado),
		kinshipAffinity: /padrasto|madrasta|entead|cunhad|sogro|sogra|afinidade|ex-|meio-|genro|nora/i.test(profileKinship(graph, options.rootCrId, crId) || ''),
	};
}
