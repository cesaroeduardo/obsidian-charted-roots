/**
 * Render an Instagram-style person profile.
 */

import type { PersonProfileData, ProfileMiniTree, ProfileRelative } from './person-profile-data';

export type HeritageProfileView = 'family' | 'pedigree' | 'fan';

export interface PersonProfileActions {
	onOpenNote?: () => void;
	onCenter?: () => void;
	onOpenRelative?: (crId: string) => void;
	onViewTree?: (view: HeritageProfileView) => void;
}

function avatar(parent: HTMLElement, person: { name: string; initials: string; avatarUrl: string | null }, cls: string): HTMLElement {
	const el = parent.createDiv({ cls });
	if (person.avatarUrl) {
		const img = el.createEl('img', { attr: { src: person.avatarUrl, alt: '' } });
		img.addEventListener('error', () => {
			img.remove();
			if (!el.querySelector('.cr-pp-initials')) {
				el.createDiv({ cls: 'cr-pp-initials', text: person.initials });
			}
		});
	} else {
		el.createDiv({ cls: 'cr-pp-initials', text: person.initials });
	}
	return el;
}

function nicknameLabel(nickname: string): string {
	const clean = nickname.replace(/^@/, '').trim();
	if (!clean) return '';
	return /\s/.test(clean) ? clean : '@' + clean;
}


function shortName(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length <= 2) return name;
	return parts[0] + ' ' + parts[parts.length - 1];
}

function treeNode(
	parent: HTMLElement,
	person: ProfileRelative,
	actions: PersonProfileActions,
	current: boolean
): void {
	const button = parent.createEl('button', {
		cls: current ? 'cr-pp-tree-node is-current' : 'cr-pp-tree-node',
		attr: { type: 'button', 'aria-label': person.name, title: person.name },
	});
	avatar(button, person, 'cr-pp-tree-avatar');
	button.createDiv({ cls: 'cr-pp-tree-name', text: shortName(person.name) });
	if (!current) {
		button.addEventListener('click', () => actions.onOpenRelative?.(person.crId));
	} else {
		button.disabled = true;
	}
}

function renderMiniTree(container: HTMLElement, tree: ProfileMiniTree, actions: PersonProfileActions): void {
	const hasAncestors = Boolean(tree.father || tree.mother || tree.otherParents.length || tree.paternalGrandparents.length || tree.maternalGrandparents.length);
	if (!hasAncestors && tree.children.length === 0) return;

	const section = container.createDiv({ cls: 'cr-pp-section cr-pp-tree' });
	const head = section.createDiv({ cls: 'cr-pp-tree-head' });
	head.createDiv({ cls: 'cr-pp-section-title', text: 'Árvore' });
	const open = head.createEl('button', { cls: 'cr-pp-link', text: 'Ver árvore', attr: { type: 'button' } });
	open.addEventListener('click', () => actions.onViewTree?.('family'));

	const modes = head.createDiv({ cls: 'cr-pp-tree-modes' });
	const modeButtons: Array<[HeritageProfileView, string]> = [
		['family', 'Família'],
		['pedigree', 'Pedigree'],
		['fan', 'Leque'],
	];
	for (const [view, label] of modeButtons) {
		const button = modes.createEl('button', { cls: 'cr-pp-mode', text: label, attr: { type: 'button' } });
		button.addEventListener('click', () => actions.onViewTree?.(view));
	}

	const chart = section.createDiv({ cls: 'cr-pp-tree-chart' });
	if (tree.paternalGrandparents.length > 0 || tree.maternalGrandparents.length > 0) {
		const row = chart.createDiv({ cls: 'cr-pp-tree-row is-grandparents' });
		const left = row.createDiv({ cls: 'cr-pp-tree-pair' });
		for (const person of tree.paternalGrandparents) treeNode(left, person, actions, false);
		const right = row.createDiv({ cls: 'cr-pp-tree-pair' });
		for (const person of tree.maternalGrandparents) treeNode(right, person, actions, false);
	}
	const parents = [tree.father, tree.mother, ...tree.otherParents].filter((item): item is ProfileRelative => !!item);
	if (parents.length > 0) {
		const row = chart.createDiv({ cls: 'cr-pp-tree-row is-parents' });
		for (const person of parents) treeNode(row, person, actions, false);
	}
	const self = chart.createDiv({ cls: 'cr-pp-tree-row is-self' });
	treeNode(self, tree.person, actions, true);
	if (tree.children.length > 0) {
		const row = chart.createDiv({ cls: 'cr-pp-tree-row is-children' });
		for (const person of tree.children) treeNode(row, person, actions, false);
	}
}

export function renderPersonProfile(
	container: HTMLElement,
	data: PersonProfileData,
	actions: PersonProfileActions = {}
): void {
	container.empty();
	container.addClass('cr-person-profile');

	const header = container.createDiv({ cls: 'cr-pp-header' });
	avatar(header, data, 'cr-pp-avatar');

	const summary = header.createDiv({ cls: 'cr-pp-summary' });
	const stats = summary.createDiv({ cls: 'cr-pp-stats' });
	for (const counter of data.counters) {
		const stat = stats.createDiv({ cls: 'cr-pp-stat' });
		stat.createDiv({ cls: 'cr-pp-stat-value', text: String(counter.value) });
		stat.createDiv({ cls: 'cr-pp-stat-label', text: counter.label });
	}

	const identity = container.createDiv({ cls: 'cr-pp-identity' });
	identity.createDiv({ cls: 'cr-pp-name', text: data.name });
	if (data.nicknames.length > 0) {
		const nicks = data.nicknames.map(nicknameLabel).filter(Boolean);
		if (nicks.length > 0) {
			identity.createDiv({ cls: 'cr-pp-nickname', text: nicks.join(' · ') });
		}
	}

	const bio = identity.createDiv({ cls: 'cr-pp-bio' });
	const bioLine = (text: string, cls = '') => {
		if (!text) return;
		bio.createDiv({ cls: ['cr-pp-bio-line', cls].filter(Boolean).join(' '), text });
	};
	bioLine(data.lifeLabel);
	bioLine(data.birthPlace);
	bioLine(data.occupation);
	bioLine(data.sideLabel);
	if (data.instagram) {
		const link = bio.createEl('a', {
			cls: 'cr-pp-instagram',
			text: '@' + data.instagram.handle,
			attr: { href: data.instagram.url, target: '_blank', rel: 'noopener' },
		});
		link.setAttribute('aria-label', 'Instagram de ' + data.name);
	}
	if (!bio.hasChildNodes()) bio.remove();

	const buttons = container.createDiv({ cls: 'cr-pp-actions' });
	const noteBtn = buttons.createEl('button', { cls: 'cr-pp-btn', text: 'Abrir nota', attr: { type: 'button' } });
	noteBtn.addEventListener('click', () => actions.onOpenNote?.());
	const centerBtn = buttons.createEl('button', { cls: 'cr-pp-btn', text: 'Centralizar na árvore', attr: { type: 'button' } });
	centerBtn.addEventListener('click', () => actions.onCenter?.());
	const treeBtn = buttons.createEl('button', { cls: 'cr-pp-btn', text: 'Ver árvore', attr: { type: 'button' } });
	treeBtn.addEventListener('click', () => actions.onViewTree?.('family'));
	if (data.instagram) {
		const ig = buttons.createEl('a', {
			cls: 'cr-pp-btn',
			text: 'Instagram',
			attr: { href: data.instagram.url, target: '_blank', rel: 'noopener' },
		});
		ig.setAttribute('role', 'button');
	}

	const groups: Array<{ title: string; people: ProfileRelative[] }> = [
		{ title: 'Pais', people: data.parents },
		{ title: 'Cônjuge', people: data.spouses },
		{ title: 'Irmãos', people: data.siblings },
		{ title: 'Filhos', people: data.children },
	];
	const visibleGroups = groups.filter(group => group.people.length > 0);
	if (visibleGroups.length > 0) {
		const highlights = container.createDiv({ cls: 'cr-pp-highlights' });
		for (const group of visibleGroups) {
			const section = highlights.createDiv({ cls: 'cr-pp-group' });
			section.createDiv({ cls: 'cr-pp-group-title', text: group.title });
			const row = section.createDiv({ cls: 'cr-pp-people' });
			for (const person of group.people) {
				const button = row.createEl('button', {
					cls: 'cr-pp-person',
					attr: { type: 'button', 'aria-label': person.name },
				});
				avatar(button, person, 'cr-pp-mini');
				button.createDiv({ cls: 'cr-pp-person-name', text: person.name });
				button.addEventListener('click', () => actions.onOpenRelative?.(person.crId));
			}
		}
	}

	renderMiniTree(container, data.miniTree, actions);

	if (data.timeline.length > 0) {
		const section = container.createDiv({ cls: 'cr-pp-section' });
		section.createDiv({ cls: 'cr-pp-section-title', text: 'Linha do tempo' });
		const list = section.createDiv({ cls: 'cr-pp-timeline' });
		for (const event of data.timeline) {
			const item = list.createDiv({ cls: 'cr-pp-event' });
			item.createDiv({ cls: 'cr-pp-event-title', text: event.title });
			const details = [event.date, event.place, event.description].filter(Boolean);
			if (details.length > 0) {
				item.createDiv({ cls: 'cr-pp-event-detail', text: details.join(' · ') });
			}
		}
	}

	if (data.sources.length > 0 || data.tasks.length > 0) {
		const section = container.createDiv({ cls: 'cr-pp-section' });
		if (data.sources.length > 0) {
			const details = section.createEl('details', { cls: 'cr-pp-details' });
			details.createEl('summary', {
				text: 'Fontes · ' + String(data.sources.length),
			});
			const list = details.createEl('ul', { cls: 'cr-pp-list' });
			for (const source of data.sources) {
				list.createEl('li', { text: source });
			}
		}
		if (data.tasks.length > 0) {
			const open = data.tasks.filter(task => !task.done).length;
			const details = section.createEl('details', { cls: 'cr-pp-details' });
			details.createEl('summary', {
				text: 'Pendências · ' + String(open) + (open === 1 ? ' aberta' : ' abertas'),
			});
			const list = details.createEl('ul', { cls: 'cr-pp-list' });
			for (const task of data.tasks) {
				const item = list.createEl('li', { cls: task.done ? 'is-done' : 'is-open', text: task.text });
				item.setAttribute('data-done', task.done ? 'true' : 'false');
			}
		}
	}
}
