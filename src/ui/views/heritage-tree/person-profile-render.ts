/**
 * Render an Instagram-style person profile.
 */

import type { PersonProfileData, ProfileRelative } from './person-profile-data';
import { getIcon, setIcon } from 'obsidian';
import { fillSilhouette, markAvatarSex } from './heritage-sex';

export type HeritageProfileView = 'family' | 'pedigree' | 'fan' | 'descendants';

export interface PersonProfileActions {
	onOpenNote?: () => void;
	onCenter?: () => void;
	onOpenRelative?: (crId: string) => void;
	onViewTree?: (view: HeritageProfileView) => void;
}

function avatar(parent: HTMLElement, person: { name: string; initials: string; avatarUrl: string | null; sex?: string | null }, cls: string): HTMLElement {
	const el = parent.createDiv({ cls });
	markAvatarSex(el, person.sex);
	if (person.avatarUrl) {
		const img = el.createEl('img', { attr: { src: person.avatarUrl, alt: '' } });
		img.addEventListener('error', () => {
			img.remove();
			if (!el.querySelector('.cr-pp-initials')) {
				fillSilhouette(el, person.sex);
			}
		});
	} else {
		fillSilhouette(el, person.sex);
	}
	return el;
}

function nicknameLabel(nickname: string): string {
	const clean = nickname.replace(/^@/, '').trim();
	if (!clean) return '';
	return /\s/.test(clean) ? clean : '@' + clean;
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
	if (data.kinshipLabel) {
		const kin = identity.createDiv({ cls: 'cr-pp-kinship', text: data.kinshipLabel });
		if (data.kinshipAffinity) kin.createSpan({ cls: 'cr-kin-badge', text: 'afinidade' });
	}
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
	const actionButton = (label: string, icon: string, action: () => void): void => {
		const button = buttons.createEl('button', { cls: 'cr-pp-btn cr-pp-primary-action', attr: { type: 'button' } });
		const iconEl = button.createSpan({ cls: 'cr-pp-btn-icon', attr: { 'aria-hidden': 'true' } });
		setIcon(iconEl, getIcon(icon) ? icon : 'users');
		button.createSpan({ cls: 'cr-pp-btn-label', text: label });
		button.addEventListener('click', action);
	};
	actionButton('Editar nota', 'pencil', () => actions.onOpenNote?.());
	actionButton('Ver árvore', getIcon('network') ? 'network' : 'users', () => actions.onViewTree?.('family'));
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

	if (data.unions && data.unions.length > 0) {
		const section = container.createDiv({ cls: 'cr-pp-section cr-pp-unions' });
		section.createDiv({ cls: 'cr-pp-section-title', text: 'Uniões' });
		for (const union of data.unions) {
			const row = section.createDiv({ cls: 'cr-pp-union' });
			const button = row.createEl('button', {
				cls: 'cr-pp-person',
				attr: { type: 'button', 'aria-label': union.partner.name },
			});
			avatar(button, union.partner, 'cr-pp-mini');
			button.createDiv({ cls: 'cr-pp-person-name', text: union.partner.name });
			button.addEventListener('click', () => actions.onOpenRelative?.(union.partner.crId));
			if (union.typeLabel || union.dates || union.children.length > 0) {
				const info = row.createDiv({ cls: 'cr-pp-union-info' });
				if (union.typeLabel) info.createDiv({ cls: 'cr-pp-union-type', text: union.typeLabel });
				if (union.dates) info.createDiv({ cls: 'cr-pp-union-dates', text: union.dates });
				if (union.children.length > 0) {
					info.createDiv({ cls: 'cr-pp-union-children', text: 'Filhos: ' + union.children.map(child => child.name).join(', ') });
				}
			}
		}
	}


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

	if (data.sources.length > 0) {
		const section = container.createDiv({ cls: 'cr-pp-section cr-pp-sources' });
		section.createDiv({ cls: 'cr-pp-section-title', text: 'Fontes · ' + String(data.sources.length) });
		const list = section.createEl('ul', { cls: 'cr-pp-list' });
		for (const source of data.sources) {
			list.createEl('li', { text: source });
		}
	}

	if (data.tasks.length > 0) {
		const open = data.tasks.filter(task => !task.done).length;
		const section = container.createDiv({ cls: 'cr-pp-section cr-pp-tasks' });
		section.createDiv({
			cls: 'cr-pp-section-title',
			text: 'Pendências · ' + String(open) + (open === 1 ? ' aberta' : ' abertas'),
		});
		const list = section.createEl('ul', { cls: 'cr-pp-list' });
		for (const task of data.tasks) {
			const item = list.createEl('li', { cls: task.done ? 'is-done' : 'is-open', text: task.text });
			item.setAttribute('data-done', task.done ? 'true' : 'false');
		}
	}
}
