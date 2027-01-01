/**
 * Open the person note selected in a heritage tree.
 * The full view and embedded code blocks share one right-sidebar leaf.
 */
import { Notice, View, type App, type TFile, type WorkspaceLeaf } from 'obsidian';
const VIEW_TYPE_PERSON_PROFILE = 'cr-person-profile';

export type HeritageClickOpen = 'sidebar' | 'tab';

interface PreviewLeaf extends WorkspaceLeaf {
	[key: symbol]: unknown;
}

interface FamilyLookup {
	ensureCacheLoaded(): void;
	getPersonByCrId(crId: string): { file?: TFile } | undefined;
}

const MARKER = Symbol.for('charted-roots.heritage-preview');

const previews = new WeakMap<App, WorkspaceLeaf>();
const queues = new WeakMap<App, Promise<void>>();

function findPreview(app: App, sourceLeaf?: WorkspaceLeaf): WorkspaceLeaf | null {
	const ws = app.workspace;
	const known = previews.get(app);
	let marked: WorkspaceLeaf | null = null;
	let knownAlive = false;

	ws.iterateAllLeaves(leaf => {
		if (leaf === sourceLeaf) return;
		if (leaf.getRoot() !== ws.rightSplit) return;
		const type = leaf.getViewState().type;
		if (type !== 'markdown' && type !== 'empty' && type !== VIEW_TYPE_PERSON_PROFILE) return;
		if (leaf === known) knownAlive = true;
		if (!marked && (leaf as PreviewLeaf)[MARKER] === true) marked = leaf;
	});

	if (known && knownAlive) return known;
	return marked;
}

export function resolveHeritagePersonFile(app: App, graph: FamilyLookup, crId: string): TFile | null {
	graph.ensureCacheLoaded();
	const person = graph.getPersonByCrId(crId);
	if (person?.file) return person.file;
	for (const file of app.vault.getMarkdownFiles()) {
		const cache = app.metadataCache.getFileCache(file);
		if (cache?.frontmatter?.cr_id === crId) return file;
	}
	return null;
}

async function openInSidebar(app: App, file: TFile, crId: string, sourceLeaf?: WorkspaceLeaf): Promise<void> {
	const ws = app.workspace;
	const previousLeaf = sourceLeaf ?? ws.getActiveViewOfType(View)?.leaf ?? null;
	const activeDoc = ws.containerEl?.ownerDocument;
	const sourceDoc = sourceLeaf?.view?.containerEl?.ownerDocument;
	const doc = sourceDoc ?? activeDoc;
	const previousFocus = doc?.activeElement as HTMLElement | null | undefined;

	let leaf = findPreview(app, sourceLeaf);
	const created = !leaf;
	if (!leaf) {
		leaf = ws.getRightLeaf(false);
	}
	if (!leaf) {
		// Some environments (for example mobile) may not provide a right sidebar.
		const fallback = ws.getLeaf('tab');
		await fallback.openFile(file);
		return;
	}

	previews.set(app, leaf);
	(leaf as PreviewLeaf)[MARKER] = true;

	try {
		if (!crId) {
			await leaf.openFile(file, { active: false });
		} else {
			await leaf.setViewState({
				type: VIEW_TYPE_PERSON_PROFILE,
				active: false,
				state: { crId },
			});
			const profile = leaf.view as (WorkspaceLeaf['view'] & { showPerson?: (id: string) => Promise<void> }) | undefined;
			if (profile && typeof profile.showPerson === 'function') {
				await profile.showPerson(crId);
			}
		}
		const right = ws.rightSplit as unknown as { collapsed?: boolean; expand?: () => void };
		if (right.collapsed && typeof right.expand === 'function') {
			right.expand();
		}
		await ws.revealLeaf(leaf);
	} catch (error) {
		if (created) {
			previews.delete(app);
			(leaf as PreviewLeaf)[MARKER] = false;
			leaf.detach();
		}
		throw error;
	} finally {
		if (previousLeaf) {
			ws.iterateAllLeaves(candidate => {
				if (candidate === previousLeaf && ws.getActiveViewOfType(View)?.leaf !== previousLeaf) {
					ws.setActiveLeaf(previousLeaf, { focus: false });
				}
			});
		}
		if (previousFocus && previousFocus.isConnected && previousFocus !== doc?.body) {
			previousFocus.focus({ preventScroll: true });
		}
	}
}

export async function openHeritagePersonNote(options: {
	app: App;
	graph: FamilyLookup;
	crId: string;
	preference?: HeritageClickOpen;
	newTab?: boolean;
	sourceLeaf?: WorkspaceLeaf;
}): Promise<void> {
	const { app, graph, crId } = options;
	const file = resolveHeritagePersonFile(app, graph, crId);
	if (!file) {
		new Notice(`Could not find note for person (${crId})`);
		return;
	}

	if (options.newTab || options.preference === 'tab') {
		const leaf = app.workspace.getLeaf('tab');
		await leaf.openFile(file);
		return;
	}

	// Serialize sidebar updates so quick clicks cannot create multiple leaves.
	const previous = queues.get(app) ?? Promise.resolve();
	const next = previous.catch(() => undefined).then(() => openInSidebar(app, file, crId, options.sourceLeaf));
	queues.set(app, next);
	try {
		await next;
	} finally {
		if (queues.get(app) === next) queues.delete(app);
	}
}

/** Update only existing profile panels; searching must not open a closed sidebar. */
export async function syncOpenHeritageProfiles(app: App, crId: string): Promise<void> {
	const update = async (): Promise<void> => {
		const leaves: WorkspaceLeaf[] = [];
		app.workspace.iterateAllLeaves(leaf => {
			if (leaf.getViewState().type === VIEW_TYPE_PERSON_PROFILE) leaves.push(leaf);
		});
		for (const leaf of leaves) {
			let alive = false;
			app.workspace.iterateAllLeaves(candidate => {
				if (candidate === leaf && candidate.getViewState().type === VIEW_TYPE_PERSON_PROFILE) alive = true;
			});
			if (!alive) continue;
			if (leaf.isDeferred) await leaf.loadIfDeferred();
			const profile = leaf.view as (WorkspaceLeaf['view'] & { showPerson?: (id: string) => Promise<void> });
			if (leaf.getViewState().type === VIEW_TYPE_PERSON_PROFILE && typeof profile.showPerson === 'function') {
				await profile.showPerson(crId);
			}
		}
		if (leaves.length > 0) app.workspace.requestSaveLayout?.();
	};
	const previous = queues.get(app) ?? Promise.resolve();
	const next = previous.catch(() => undefined).then(update);
	queues.set(app, next);
	try {
		await next;
	} finally {
		if (queues.get(app) === next) queues.delete(app);
	}
}
