import { ItemView, TFile, WorkspaceLeaf, setIcon, setTooltip } from 'obsidian';
import type CanvasRootsPlugin from '../../main';
import type { PersonNode } from '../core/family-graph';
import { resolvePersonAvatarFile } from '../ui/views/heritage-tree/heritage-avatar';
import { fillSilhouette, markAvatarSex } from '../ui/views/heritage-tree/heritage-sex';
import { kinshipLabel } from '../ui/views/heritage-tree/heritage-kinship';
import { defaultHeritageRoot } from '../ui/views/heritage-tree/heritage-search';
import { openHeritagePersonNote } from '../ui/views/heritage-tree/heritage-open-note';
import {
	MONTH_NAMES_PT,
	birthdayAgeLabel,
	collectBirthdayEntries,
	daysInMonth,
	entriesForMonth,
	upcomingEntries,
	type BirthdayEntry,
} from './birthday-data';

export const VIEW_TYPE_BIRTHDAY_CALENDAR = 'cr-birthday-calendar';

const sessionFilters = {
	deceased: false,
	births: true,
	deaths: false,
};

const WEEKDAYS_PT = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export class BirthdayCalendarView extends ItemView {
	private month = new Date().getMonth();
	private year = new Date().getFullYear();
	private showBirths = sessionFilters.births;
	private showDeaths = sessionFilters.deaths;
	private showDeceased = sessionFilters.deceased;
	private selectedDay: number | null = null;

	constructor(leaf: WorkspaceLeaf, private readonly plugin: CanvasRootsPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE_BIRTHDAY_CALENDAR;
	}

	getDisplayText(): string {
		return 'Calendário de aniversários';
	}

	getIcon(): string {
		return 'cake';
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass('cr-birthday-view');
		this.registerEvent(this.app.metadataCache.on('changed', () => this.render()));
		this.render();
	}

	private people(): PersonNode[] {
		const graph = this.plugin.createFamilyGraphService();
		graph.ensureCacheLoaded();
		return graph.getAllPeople();
	}

	private avatarUrl(person: PersonNode | undefined): string | null {
		if (!person?.file) return null;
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
		return file instanceof TFile ? this.app.vault.getResourcePath(file) : null;
	}

	private render(): void {
		const root = this.contentEl;
		root.empty();
		root.addClass('cr-birthday-view');

		const today = new Date();
		const graphPeople = this.people();
		const byId = new Map(graphPeople.map(person => [person.crId, person]));
		const deathsSelected = this.showDeaths;
		const includeDeceased = deathsSelected || this.showDeceased;
		const entries = collectBirthdayEntries(graphPeople, {
			births: this.showBirths,
			deaths: this.showDeaths,
			living: true,
			deceased: includeDeceased,
			year: this.year,
			statusOf: (person) => {
				if (!person.file) return null;
				const fm = this.app.metadataCache.getFileCache(person.file)?.frontmatter as Record<string, unknown> | undefined;
				const status = fm?.status;
				return typeof status === 'string' ? status : null;
			},
		});
		const monthEntries = entriesForMonth(entries, this.month + 1);

		const header = root.createDiv({ cls: 'cr-bday-header' });
		const prev = header.createEl('button', { cls: 'cr-bday-nav', attr: { type: 'button', 'aria-label': 'Mês anterior' } });
		setIcon(prev, 'chevron-left');
		setTooltip(prev, 'Mês anterior');
		prev.addEventListener('click', () => this.shiftMonth(-1));

		header.createDiv({
			cls: 'cr-bday-title',
			text: MONTH_NAMES_PT[this.month] + ' ' + String(this.year),
		});

		const next = header.createEl('button', { cls: 'cr-bday-nav', attr: { type: 'button', 'aria-label': 'Próximo mês' } });
		setIcon(next, 'chevron-right');
		setTooltip(next, 'Próximo mês');
		next.addEventListener('click', () => this.shiftMonth(1));

		const todayBtn = header.createEl('button', { cls: 'cr-bday-today-btn', text: 'Hoje', attr: { type: 'button' } });
		todayBtn.addEventListener('click', () => {
			this.month = today.getMonth();
			this.year = today.getFullYear();
			this.selectedDay = today.getDate();
			this.render();
		});

		const treeBtn = header.createEl('button', {
			cls: 'cr-bday-nav cr-bday-tree-btn',
			attr: { type: 'button', 'aria-label': 'Abrir árvore genealógica' },
		});
		setIcon(treeBtn, 'network');
		treeBtn.querySelector('svg')?.setAttribute('aria-hidden', 'true');
		setTooltip(treeBtn, 'Abrir árvore genealógica');
		treeBtn.addEventListener('click', () => {
			void (async () => {
				const workspace = this.app.workspace;
				const leaves = workspace.getLeavesOfType('canvas-roots-family-chart');
				const existing = leaves.find(leaf => leaf.getRoot() === workspace.rootSplit) ?? leaves[0];
				if (existing) {
					await workspace.revealLeaf(existing);
					workspace.setActiveLeaf(existing);
					return;
				}
				await this.plugin.activateFamilyChartView();
			})();
		});

		const filters = root.createDiv({ cls: 'cr-bday-filters' });
		const typeGroup = filters.createDiv({ cls: 'cr-bday-filter-group' });
		
		const checks = typeGroup.createDiv({ cls: 'cr-bday-checks' });
		this.checkToggle(checks, 'Nascimento', this.showBirths, () => {
			if (this.showBirths && !this.showDeaths) return;
			this.showBirths = !this.showBirths;
			sessionFilters.births = this.showBirths;
			this.render();
		});
		this.checkToggle(checks, 'Falecimento', this.showDeaths, () => {
			if (this.showDeaths && !this.showBirths) return;
			this.showDeaths = !this.showDeaths;
			sessionFilters.deaths = this.showDeaths;
			this.render();
		});

		const forced = this.showDeaths;
		const deceasedOn = forced || this.showDeceased;
		const deceased = filters.createEl('button', {
			cls: 'cr-bday-switch' + (deceasedOn ? ' is-on' : '') + (forced ? ' is-disabled' : ''),
			attr: {
				type: 'button',
				role: 'switch',
				'aria-checked': String(deceasedOn),
				'aria-disabled': String(forced),
			},
		});
		if (forced) {
			deceased.disabled = true;
			deceased.setAttribute('data-tooltip', 'Sempre ativo para aniversários de falecimento');
			setTooltip(deceased, 'Sempre ativo para aniversários de falecimento');
		}
		deceased.createSpan({ cls: 'cr-bday-switch-label', text: 'Mostrar falecidos' });
		deceased.createSpan({ cls: 'checkbox-container' + (deceasedOn ? ' is-enabled' : '') });
		deceased.addEventListener('click', () => {
			if (this.showDeaths) return;
			this.showDeceased = !this.showDeceased;
			sessionFilters.deceased = this.showDeceased;
			this.render();
		});

		const body = root.createDiv({ cls: 'cr-bday-body' });
		const main = body.createDiv({ cls: 'cr-bday-main' });
		this.renderGrid(main, monthEntries, today, byId);
		this.renderList(main, monthEntries, byId, today);

		const side = body.createDiv({ cls: 'cr-bday-side' });
		side.createDiv({ cls: 'cr-bday-side-title', text: 'Próximos aniversários' });
		const upcoming = upcomingEntries(entries, today, 10);
		if (upcoming.length === 0) {
			side.createDiv({ cls: 'cr-bday-empty', text: 'Nenhum aniversário com dia conhecido.' });
		}
		for (const entry of upcoming) {
			this.renderPerson(side, entry, byId.get(entry.crId), today, true);
		}
	}

	private checkToggle(parent: HTMLElement, label: string, checked: boolean, onClick: () => void): void {
		const button = parent.createEl('label', { cls: 'cr-bday-check' });
		const input = button.createEl('input', { attr: { type: 'checkbox' } });
		input.checked = checked;
		button.createSpan({ text: label });
		input.addEventListener('change', () => onClick());
	}

	private segmentButton(parent: HTMLElement, label: string, checked: boolean, onClick: () => void): void {
		const button = parent.createEl('button', {
			cls: 'cr-bday-segment' + (checked ? ' is-on' : ''),
			attr: { type: 'button', 'aria-pressed': String(checked) },
		});
		button.setText(label);
		button.addEventListener('click', onClick);
	}

	private shiftMonth(delta: number): void {
		const date = new Date(this.year, this.month + delta, 1);
		this.month = date.getMonth();
		this.year = date.getFullYear();
		this.selectedDay = null;
		this.render();
	}

	private renderGrid(parent: HTMLElement, entries: BirthdayEntry[], today: Date, byId: Map<string, PersonNode>): void {
		const grid = parent.createDiv({ cls: 'cr-bday-grid' });
		for (const name of ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']) {
			grid.createDiv({ cls: 'cr-bday-dow', text: name });
		}
		const first = new Date(this.year, this.month, 1);
		const offset = (first.getDay() + 6) % 7;
		for (let i = 0; i < offset; i++) grid.createDiv({ cls: 'cr-bday-cell is-empty' });
		const total = daysInMonth(this.year, this.month + 1);
		const isCurrentMonth = today.getFullYear() === this.year && today.getMonth() === this.month;
		for (let day = 1; day <= total; day++) {
			const dayEntries = entries.filter(entry => entry.day === day || (entry.day === 29 && entry.month === 2 && day === 28 && total === 28));
			const cell = grid.createEl('button', {
				cls: 'cr-bday-cell',
				attr: { type: 'button', 'aria-label': String(day) },
			});
			if (isCurrentMonth && today.getDate() === day) cell.addClass('is-today');
			if (this.selectedDay === day) cell.addClass('is-selected');
			if (dayEntries.length > 0) cell.addClass('has-events');
			cell.createSpan({ cls: 'cr-bday-daynum', text: String(day) });
			if (dayEntries.length > 0) {
				const faces = cell.createSpan({ cls: 'cr-bday-faces' });
				for (const entry of dayEntries.slice(0, 2)) {
					const face = faces.createSpan({ cls: 'cr-bday-face' });
					const person = byId.get(entry.crId);
					markAvatarSex(face, entry.sex ?? person?.sex);
					const url = this.avatarUrl(person);
					if (url) {
						const img = face.createEl('img', { attr: { src: url, alt: '' } });
						img.addEventListener('error', () => {
							img.remove();
							if (!face.querySelector('.cr-sex-silhouette')) fillSilhouette(face, entry.sex ?? person?.sex);
						});
					} else {
						fillSilhouette(face, entry.sex ?? person?.sex);
					}
				}
				if (dayEntries.length > 2) faces.createSpan({ cls: 'cr-bday-count', text: '+' + String(dayEntries.length - 2) });
			}
			cell.addEventListener('click', () => {
				this.selectedDay = this.selectedDay === day ? null : day;
				this.render();
			});
		}
	}

	private renderList(parent: HTMLElement, entries: BirthdayEntry[], byId: Map<string, PersonNode>, today: Date): void {
		const list = parent.createDiv({ cls: 'cr-bday-list' });
		const visible = this.selectedDay === null
			? entries
			: entries.filter(entry => entry.day === this.selectedDay);
		if (visible.length === 0) {
			list.createDiv({ cls: 'cr-bday-empty', text: 'Nenhum aniversário neste período.' });
			return;
		}
		let lastDay: number | null | undefined;
		for (const entry of visible) {
			if (entry.day !== lastDay) {
				lastDay = entry.day;
				list.createDiv({
					cls: 'cr-bday-dayhead',
					text: entry.day ? String(entry.day).padStart(2, '0') + ' de ' + MONTH_NAMES_PT[this.month].toLowerCase() : 'Dia desconhecido',
				});
			}
			this.renderPerson(list, entry, byId.get(entry.crId), today, false);
		}
	}

	private renderPerson(
		parent: HTMLElement,
		entry: BirthdayEntry,
		person: PersonNode | undefined,
		today: Date,
		showMonth: boolean
	): void {
		const row = parent.createDiv({ cls: 'cr-bday-person', attr: { role: 'button', tabindex: '0' } });
		const isToday = entry.day === today.getDate() && entry.month === today.getMonth() + 1;
		if (isToday) row.addClass('is-today');
		const upcoming = upcomingEntries([entry], today, 1).length === 1 && !isToday;
		if (upcoming && showMonth) row.addClass('is-upcoming');

		const avatar = row.createDiv({ cls: 'cr-bday-avatar' });
		markAvatarSex(avatar, entry.sex ?? person?.sex);
		const url = this.avatarUrl(person);
		if (url) {
			const img = avatar.createEl('img', { attr: { src: url, alt: '' } });
			img.addEventListener('error', () => {
				img.remove();
				if (!avatar.querySelector('.cr-sex-silhouette')) fillSilhouette(avatar, entry.sex ?? person?.sex);
			});
		} else {
			fillSilhouette(avatar, entry.sex ?? person?.sex);
		}
		const text = row.createDiv({ cls: 'cr-bday-person-text' });
		text.createDiv({ cls: 'cr-bday-name', text: entry.name });
		const meta = text.createDiv({ cls: 'cr-bday-meta' });
		const rootId = defaultHeritageRoot(this.plugin.settings.defaultRootPersonCrId, id => this.people().some(item => item.crId === id));
		const relation = kinshipLabel(this.people(), rootId, entry.crId);
		if (relation) {
			meta.createSpan({ cls: 'cr-bday-kin', text: relation });
			if (/padrasto|madrasta|entead|cunhad|sogro|sogra|afinidade|ex-|meio-/i.test(relation)) {
				meta.createSpan({ cls: 'cr-kin-badge', text: 'afinidade' });
			}
		}
		const age = birthdayAgeLabel(entry);
		if (relation && age) meta.createSpan({ cls: 'cr-bday-sep', text: '·' });
		if (age) meta.createSpan({ cls: 'cr-bday-age', text: age });

		const when = row.createDiv({ cls: 'cr-bday-when' });
		if (entry.day) {
			when.createDiv({ cls: 'cr-bday-when-day', text: String(entry.day) });
			const date = new Date(this.year, entry.month - 1, entry.day);
			const month = MONTH_NAMES_PT[entry.month - 1].slice(0, 3).toLowerCase();
			const dow = WEEKDAYS_PT[date.getDay()].replace('-feira', '').slice(0, 3);
			when.createDiv({ cls: 'cr-bday-when-sub', text: month + ' · ' + dow });
		}

		row.addEventListener('click', () => {
			void openHeritagePersonNote({
				app: this.app,
				graph: this.plugin.createFamilyGraphService(),
				crId: entry.crId,
				preference: this.plugin.settings.heritageTreeClickOpen,
				sourceLeaf: this.leaf,
			});
		});
	}
}
