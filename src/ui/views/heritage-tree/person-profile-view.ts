/**
 * Right-sidebar person profile for the heritage tree.
 */

import { ItemView, Notice, TFile, WorkspaceLeaf } from 'obsidian';
import type CanvasRootsPlugin from '../../../../main';
import type { PersonNode } from '../../../core/family-graph';
import { resolvePersonAvatarFile } from './heritage-avatar';
import { buildPersonProfile, setProfileTaskDone } from './person-profile-data';
import { collectProfileDocuments } from './person-profile-documents';
import { defaultHeritageRoot } from './heritage-search';
import { renderPersonProfile, type HeritageProfileView } from './person-profile-render';
import { resolveHeritagePersonFile } from './heritage-open-note';
import { VIEW_TYPE_FAMILY_CHART, FamilyChartView } from '../family-chart-view';

export const VIEW_TYPE_PERSON_PROFILE = 'cr-person-profile';

interface PersonProfileState {
	crId?: string;
}

export class PersonProfileView extends ItemView {
	private crId: string | null = null;
	private renderSequence = 0;
	private renderedPersonId: string | null = null;
	private pendingScrollTop = 0;
	private documentRefreshTimer: number | null = null;

	private scheduleDocumentRefresh(): void {
		if (this.documentRefreshTimer !== null) window.clearTimeout(this.documentRefreshTimer);
		this.documentRefreshTimer = window.setTimeout(() => {
			this.documentRefreshTimer = null;
			void this.renderProfile();
		}, 300);
	}

	async onClose(): Promise<void> {
		if (this.documentRefreshTimer !== null) window.clearTimeout(this.documentRefreshTimer);
		this.documentRefreshTimer = null;
		this.renderSequence++;
	}

	constructor(leaf: WorkspaceLeaf, private readonly plugin: CanvasRootsPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE_PERSON_PROFILE;
	}

	getDisplayText(): string {
		return this.crId ? 'Perfil' : 'Perfil da pessoa';
	}

	getIcon(): string {
		return 'user';
	}

	getState(): Record<string, unknown> {
		return { crId: this.crId ?? undefined };
	}

	async setState(state: PersonProfileState, result: { history: boolean }): Promise<void> {
		if (state?.crId) this.crId = state.crId;
		await super.setState(state, result);
		await this.renderProfile();
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass('cr-person-profile-view');
		this.registerEvent(this.app.metadataCache.on('changed', () => {
			void this.renderProfile();
		}));
		this.registerEvent(this.app.metadataCache.on('resolve', () => {
			this.scheduleDocumentRefresh();
		}));
		const refresh = () => this.scheduleDocumentRefresh();
		this.registerEvent(this.app.vault.on('delete', refresh));
		this.registerEvent(this.app.vault.on('rename', refresh));
		await this.renderProfile();
	}

	async showPerson(crId: string): Promise<void> {
		if (this.crId !== crId) this.pendingScrollTop = 0;
		this.crId = crId;
		await this.renderProfile();
	}

	private avatarUrl(person: PersonNode): string | null {
		if (!person.file) return null;
		const fm = this.app.metadataCache.getFileCache(person.file)?.frontmatter as Record<string, unknown> | undefined;
		const file = resolvePersonAvatarFile({
			frontmatter: fm,
			mediaFallback: person.media,
			sourcePath: person.file.path,
			lookup: {
				getByPath: (path) => {
					const found = this.app.vault.getAbstractFileByPath(path);
					return found instanceof TFile ? found : null;
				},
				getFirstLinkpathDest: (linkpath, sourcePath) =>
					this.app.metadataCache.getFirstLinkpathDest(linkpath, sourcePath),
			},
		});
		if (!file || !(file instanceof TFile)) return null;
		return this.app.vault.getResourcePath(file);
	}

	private async renderProfile(): Promise<void> {
		const sequence = ++this.renderSequence;
		const container = this.contentEl;
		const personId = this.crId;
		const scrollTop = container.scrollTop || (this.renderedPersonId === personId ? this.pendingScrollTop : 0);
		this.pendingScrollTop = scrollTop;
		container.empty();
		container.addClass('cr-person-profile-view');
		if (!this.crId) {
			container.createDiv({ cls: 'cr-pp-empty', text: 'Selecione uma pessoa na árvore.' });
			return;
		}

		const graph = this.plugin.createFamilyGraphService();
		graph.ensureCacheLoaded();
		const person = graph.getPersonByCrId(this.crId);
		const file = person?.file ?? resolveHeritagePersonFile(this.app, graph, this.crId);
		const frontmatter = file
			? this.app.metadataCache.getFileCache(file)?.frontmatter as Record<string, unknown> | undefined
			: undefined;
		const markdown = file ? await this.app.vault.cachedRead(file) : '';
		const selectedId = this.crId;
		const data = buildPersonProfile({
			graph,
			crId: selectedId,
			frontmatter,
			markdown,
			avatarUrl: (item) => this.avatarUrl(item),
			rootCrId: defaultHeritageRoot(this.plugin.settings.defaultRootPersonCrId, id => !!graph.getPersonByCrId(id)),
		});
		// A newer selection may have started while this note was being read.
		if (sequence !== this.renderSequence) return;
		if (!data) {
			container.createDiv({ cls: 'cr-pp-empty', text: 'Pessoa não encontrada.' });
			return;
		}
		if (file) data.documents = collectProfileDocuments(this.app, file, markdown);

		renderPersonProfile(container, data, {
			onOpenDocument: (path) => {
				const target = this.app.vault.getAbstractFileByPath(path);
				if (target instanceof TFile) {
					void this.app.workspace.getLeaf('tab').openFile(target);
				} else {
					new Notice('Documento não encontrado.');
				}
			},
			onToggleTask: file ? (task, done) => {
				void (async () => {
					let changed = false;
					try {
						await this.app.vault.process(file, content => {
							const next = setProfileTaskDone(content, task, done);
							if (next === null) return content;
							changed = true;
							return next;
						});
						if (!changed) new Notice('A pendência mudou na nota. O perfil foi atualizado.');
					} catch (error) {
						console.error(error);
						new Notice('Não foi possível salvar a pendência.');
					}
					if (this.crId === selectedId) await this.renderProfile();
				})();
			} : undefined,
			onOpenNote: () => {
				void this.openNote();
			},
			onCenter: () => {
				void this.centerInTree();
			},
			onOpenRelative: (crId) => {
				void this.showPerson(crId);
			},
			onViewTree: (view) => {
				void this.openTree(view);
			},
		});
		container.scrollTop = this.renderedPersonId === personId ? scrollTop : 0;
		this.renderedPersonId = personId;
		this.pendingScrollTop = container.scrollTop;
	}

	private async openNote(): Promise<void> {
		if (!this.crId) return;
		const graph = this.plugin.createFamilyGraphService();
		const file = resolveHeritagePersonFile(this.app, graph, this.crId);
		if (!file) return;
		const leaf = this.app.workspace.getLeaf('tab');
		await leaf.openFile(file);
	}

	private async openTree(view: HeritageProfileView): Promise<void> {
		if (!this.crId) return;
		const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_FAMILY_CHART);
		const leaf = leaves.find(item => item.getRoot() === this.app.workspace.rootSplit)
			?? leaves[0];
		if (leaf && leaf.view instanceof FamilyChartView) {
			leaf.view.setHeritageView(view);
			leaf.view.focusHeritagePerson(this.crId);
			await this.app.workspace.revealLeaf(leaf);
			return;
		}
		await this.plugin.activateFamilyChartView(this.crId, true, false, { heritageView: view });
	}

	private async centerInTree(): Promise<void> {
		if (!this.crId) return;
		const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_FAMILY_CHART);
		const leaf = leaves.find(item => item.view instanceof FamilyChartView) ?? leaves[0];
		if (leaf && leaf.view instanceof FamilyChartView) {
			leaf.view.focusHeritagePerson(this.crId);
			await this.app.workspace.revealLeaf(leaf);
			return;
		}
		await this.plugin.activateFamilyChartView(this.crId, true, false);
	}
}
