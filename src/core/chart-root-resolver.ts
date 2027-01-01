/**
 * Resolve which person should be the Family Chart / heritage tree root.
 *
 * Priority:
 * 1. Explicit preferred cr_id (command arg, code block, view state)
 * 2. Settings `defaultRootPersonCrId`
 * 3. Active note when it is a person with cr_id
 * 4. Note marked `root_person: true` (exactly one)
 * 5. First person in the graph (stable by name) so the chart never opens empty
 */

import type { App, TFile } from 'obsidian';
import type { FamilyGraphService, PersonNode } from './family-graph';
import type { CanvasRootsSettings } from '../settings';

export interface ChartRootResolution {
	crId: string | null;
	person: PersonNode | null;
	source:
		| 'preferred'
		| 'setting'
		| 'active-note'
		| 'root-person-marker'
		| 'fallback'
		| 'none';
}

function isPersonFrontmatter(fm: Record<string, unknown> | undefined): boolean {
	if (!fm) return false;
	if (typeof fm.cr_id !== 'string' || !fm.cr_id) return false;
	if (fm.cr_type === 'person' || fm.type === 'person' || fm.type === 'pessoa') return true;
	// Legacy: cr_id without an explicit non-person type
	if (fm.cr_type === undefined && fm.type === undefined) return true;
	return false;
}

function getActivePersonCrId(app: App): string | null {
	const activeFile = app.workspace.getActiveFile();
	if (!activeFile || activeFile.extension !== 'md') return null;
	const cache = app.metadataCache.getFileCache(activeFile);
	const fm = cache?.frontmatter as Record<string, unknown> | undefined;
	if (!isPersonFrontmatter(fm)) return null;
	return typeof fm?.cr_id === 'string' ? fm.cr_id : null;
}

function pickFallbackPerson(people: PersonNode[]): PersonNode | null {
	if (people.length === 0) return null;
	const sorted = [...people].sort((a, b) =>
		a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
	);
	return sorted[0] ?? null;
}

/**
 * Resolve a chart root person for opening Family Chart / heritage tree views.
 */
export function resolveChartRootPerson(options: {
	app: App;
	settings: CanvasRootsSettings;
	familyGraph: FamilyGraphService;
	preferredCrId?: string | null;
	/** When true, skip active-note lookup (e.g. Control Center open-new). */
	ignoreActiveNote?: boolean;
}): ChartRootResolution {
	const { app, settings, familyGraph, preferredCrId, ignoreActiveNote } = options;

	const resolveExisting = (crId: string | null | undefined): PersonNode | null => {
		if (!crId) return null;
		return familyGraph.getPersonByCrId(crId) ?? null;
	};

	if (preferredCrId) {
		const person = resolveExisting(preferredCrId);
		if (person) {
			return { crId: person.crId, person, source: 'preferred' };
		}
	}

	const settingCrId = settings.defaultRootPersonCrId?.trim();
	if (settingCrId) {
		const person = resolveExisting(settingCrId);
		if (person) {
			return { crId: person.crId, person, source: 'setting' };
		}
	}

	if (!ignoreActiveNote) {
		const activeCrId = getActivePersonCrId(app);
		const person = resolveExisting(activeCrId);
		if (person) {
			return { crId: person.crId, person, source: 'active-note' };
		}
	}

	const { rootPerson } = familyGraph.getMarkedRootPerson();
	if (rootPerson) {
		return { crId: rootPerson.crId, person: rootPerson, source: 'root-person-marker' };
	}

	const fallback = pickFallbackPerson(familyGraph.getAllPeople());
	if (fallback) {
		return { crId: fallback.crId, person: fallback, source: 'fallback' };
	}

	return { crId: null, person: null, source: 'none' };
}

/**
 * Convenience: resolve only the cr_id string (or null).
 */
export function resolveChartRootCrId(options: {
	app: App;
	settings: CanvasRootsSettings;
	familyGraph: FamilyGraphService;
	preferredCrId?: string | null;
	ignoreActiveNote?: boolean;
}): string | null {
	return resolveChartRootPerson(options).crId;
}

/**
 * Read cr_id from a markdown file if it looks like a person note.
 */
export function getPersonCrIdFromFile(app: App, file: TFile | null): string | null {
	if (!file || file.extension !== 'md') return null;
	const cache = app.metadataCache.getFileCache(file);
	const fm = cache?.frontmatter as Record<string, unknown> | undefined;
	if (!isPersonFrontmatter(fm)) return null;
	return typeof fm?.cr_id === 'string' ? fm.cr_id : null;
}
