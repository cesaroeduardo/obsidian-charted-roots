import { describe, expect, it } from 'vitest';
import type { App, TFile, WorkspaceLeaf } from 'obsidian';
import { openHeritagePersonNote } from '../src/ui/views/heritage-tree/heritage-open-note';

function setup() {
	const root = {};
	const right = {
		collapsed: true,
		expand() { this.collapsed = false; },
	};
	type FakeLeaf = {
		id: string;
		root: object;
		file: string | null;
		active?: boolean;
		viewType: string;
		profileId: string | null;
		getRoot(): object;
		getViewState(): { type: string };
		openFile(file: TFile, state?: { active?: boolean }): Promise<void>;
		setViewState(state: { type: string; active?: boolean; state?: { crId?: string } }): Promise<void>;
		detach(): void;
	};
	const leaves: FakeLeaf[] = [];
	const storage = new Map<string, unknown>();
	let seq = 0;
	const makeLeaf = (parent: object): FakeLeaf => {
		const leaf: FakeLeaf = {
			id: `leaf-${++seq}`,
			root: parent,
			file: null,
			viewType: 'empty',
			profileId: null,
			getRoot() { return this.root; },
			getViewState() { return { type: this.viewType !== 'empty' ? this.viewType : (this.file ? 'markdown' : 'empty') }; },
			async setViewState(state) {
				this.viewType = state.type;
				this.profileId = state.state?.crId ?? null;
				this.active = state.active;
			},
			async openFile(file, state) {
				await Promise.resolve();
				this.file = file.path;
				this.active = state?.active;
				if (state?.active !== false) workspace.activeLeaf = this;
			},
			detach() {
				const i = leaves.indexOf(this);
				if (i >= 0) leaves.splice(i, 1);
			},
		};
		leaves.push(leaf);
		return leaf;
	};
	const tree = makeLeaf(root);
	const workspace = {
		rightSplit: right,
		activeLeaf: tree as FakeLeaf | null,
		iterateAllLeaves(cb: (leaf: FakeLeaf) => void) { [...leaves].forEach(cb); },
		getRightLeaf() { return makeLeaf(right); },
		getLeaf() { return makeLeaf(root); },
		async revealLeaf() { right.collapsed = false; },
		getActiveViewOfType() {
		return workspace.activeLeaf ? { leaf: workspace.activeLeaf } : null;
	},
	setActiveLeaf(leaf: FakeLeaf) { this.activeLeaf = leaf; },
	};
	const a = { path: 'A.md' } as TFile;
	const b = { path: 'B.md' } as TFile;
	const app = {
		workspace,
		vault: { getMarkdownFiles: () => [a, b] },
		metadataCache: { getFileCache: (f: TFile) => ({ frontmatter: { cr_id: f === b ? 'b' : 'a' } }) },
		loadLocalStorage: (k: string) => storage.get(k) ?? null,
		saveLocalStorage: (k: string, v: unknown) => { storage.set(k, v); },
	} as unknown as App;
	const graph = {
		ensureCacheLoaded() {},
		getPersonByCrId: (id: string) => id === 'a' ? { file: a } : undefined,
	};
	const open = (crId: string, extra: { newTab?: boolean; preference?: 'sidebar' | 'tab' } = {}) =>
		openHeritagePersonNote({ app, graph, crId, sourceLeaf: tree as unknown as WorkspaceLeaf, ...extra });
	return { app, right, root, leaves, tree, workspace, open, makeLeaf };
}

describe('openHeritagePersonNote', () => {
	it('opens in the right sidebar, reveals it and keeps the tree active', async () => {
		const t = setup();
		await t.open('a');
		const side = t.leaves.filter(l => l.root === t.right);
		expect(side).toHaveLength(1);
		expect(side[0].viewType).toBe('cr-person-profile');
		expect(side[0].profileId).toBe('a');
		expect(side[0].active).toBe(false);
		expect(t.right.collapsed).toBe(false);
		expect(t.workspace.activeLeaf).toBe(t.tree);
	});

	it('reuses one sidebar leaf, including for simultaneous clicks', async () => {
		const t = setup();
		const unrelated = t.makeLeaf(t.right);
		unrelated.file = 'Other.md';
		await Promise.all([t.open('a'), t.open('b'), t.open('a')]);
		const side = t.leaves.filter(l => l.root === t.right);
		expect(side).toHaveLength(2);
		expect(unrelated.file).toBe('Other.md');
		expect(side[1].viewType).toBe('cr-person-profile');
		expect(side[1].profileId).toBe('a');
	});

	it('creates a new sidebar leaf after the previous one is closed', async () => {
		const t = setup();
		await t.open('a');
		t.leaves.find(l => l.root === t.right)!.detach();
		await t.open('b');
		const side = t.leaves.filter(l => l.root === t.right);
		expect(side).toHaveLength(1);
		expect(side[0].viewType).toBe('cr-person-profile');
		expect(side[0].profileId).toBe('b');
	});

	it('opens a new tab with the modifier or the new-tab preference', async () => {
		const t = setup();
		await t.open('a', { newTab: true });
		await t.open('b', { preference: 'tab' });
		expect(t.leaves.filter(l => l.root === t.right)).toHaveLength(0);
		expect(t.leaves.filter(l => l.root === t.root).map(l => l.file)).toEqual([null, 'A.md', 'B.md']);
	});
});

describe('syncOpenHeritageProfiles', () => {
	it('does nothing when the profile sidebar is closed', async () => {
		const { syncOpenHeritageProfiles } = await import('../src/ui/views/heritage-tree/heritage-open-note');
		const t = setup();
		await syncOpenHeritageProfiles(t.app, 'a');
		expect(t.leaves).toHaveLength(1);
		expect(t.right.collapsed).toBe(true);
	});

	it('updates an existing profile, including a deferred one', async () => {
		const { syncOpenHeritageProfiles } = await import('../src/ui/views/heritage-tree/heritage-open-note');
		const t = setup();
		const leaf = t.makeLeaf(t.right);
		leaf.viewType = 'cr-person-profile';
		let loaded = false;
		Object.assign(leaf, {
			isDeferred: true,
			async loadIfDeferred() { loaded = true; },
			view: { async showPerson(id: string) { leaf.profileId = id; } },
		});
		await syncOpenHeritageProfiles(t.app, 'a');
		expect(loaded).toBe(true);
		expect(leaf.profileId).toBe('a');
		expect(t.leaves).toHaveLength(2);
		expect(t.workspace.activeLeaf).toBe(t.tree);
	});
});
