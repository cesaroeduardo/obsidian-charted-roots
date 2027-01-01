/**
 * Render an Instagram-style person profile.
 */

import type { PersonProfileData, ProfileRelative, ProfileTask } from './person-profile-data';
import { getIcon, setIcon, setTooltip } from 'obsidian';
import { SOCIAL_ICONS } from './person-profile-social-icons';
import { fillSilhouette, markAvatarSex } from './heritage-sex';

export type HeritageProfileView = 'family' | 'pedigree' | 'fan' | 'descendants';

export interface PersonProfileActions {
	onOpenNote?: () => void;
	onOpenDocument?: (path: string) => void;
	onToggleTask?: (task: ProfileTask, done: boolean) => void;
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
	return nickname.trim().replace(/^@+/, '').trim();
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
	const nicks = data.nicknames.length > 0 ? data.nicknames.map(nicknameLabel).filter(Boolean) : [];
	if (nicks.length > 0) {
		identity.createDiv({ cls: 'cr-pp-nickname', text: nicks.join(' · ') });
	}
	if (data.kinshipLabel) {
		const kin = identity.createDiv({ cls: 'cr-pp-kinship', text: data.kinshipLabel });
		if (data.kinshipAffinity) kin.createSpan({ cls: 'cr-kin-badge', text: 'afinidade' });
	}

	const bio = identity.createDiv({ cls: 'cr-pp-bio' });
	const bioLine = (text: string, cls = '') => {
		if (!text) return;
		bio.createDiv({ cls: ['cr-pp-bio-line', cls].filter(Boolean).join(' '), text });
	};
	const location = (parent: HTMLElement, place: string, label?: string): void => {
		if (!place) return;
		const wrap = parent.createSpan({ cls: 'cr-pp-location' });
		const icon = wrap.createSpan({ cls: 'cr-pp-location-icon', attr: { 'aria-hidden': 'true' } });
		if (getIcon('map-pin')) {
			setIcon(icon, 'map-pin');
		} else {
			icon.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
		}
		wrap.createSpan({ cls: 'cr-pp-location-text', text: (label ? label + ': ' : '') + place });
	};
	bioLine(data.lifeLabel);
	bioLine(data.birthdayCountdown || '', 'cr-pp-birthday-countdown');
	if (data.birthPlace) location(bio.createDiv({ cls: 'cr-pp-bio-line' }), data.birthPlace);
	for (const item of data.additionalPlaces ?? []) {
		location(bio.createDiv({ cls: 'cr-pp-bio-line' }), item.place, item.label);
	}
	bioLine(data.occupation);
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

	if (data.socialLinks && data.socialLinks.length > 0) {
		const section = container.createDiv({ cls: 'cr-pp-section cr-pp-social' });
		section.createDiv({ cls: 'cr-pp-section-title', text: 'Redes sociais' });
		const row = section.createDiv({ cls: 'cr-pp-social-links' });
		for (const social of data.socialLinks) {
			const link = row.createEl('a', {
				cls: 'cr-pp-social-link external-link',
				attr: {
					href: social.url,
					target: '_blank',
					rel: 'noopener noreferrer',
					'aria-label': social.label + ': ' + social.tooltip,
				},
			});
			link.innerHTML = SOCIAL_ICONS[social.network];
			link.dataset.network = social.network;
			if (social.network === 'site') {
				const host = new URL(social.url).hostname;
				const favicon = link.ownerDocument.createElement('img');
				favicon.className = 'cr-pp-social-favicon';
				favicon.alt = '';
				favicon.width = 22;
				favicon.height = 22;
				favicon.loading = 'lazy';
				favicon.referrerPolicy = 'no-referrer';
				favicon.addEventListener('error', () => {
					link.innerHTML = SOCIAL_ICONS.site;
				}, { once: true });
				favicon.src = 'https://www.google.com/s2/favicons?domain=' + encodeURIComponent(host) + '&sz=64';
				link.replaceChildren(favicon);
			}
			setTooltip(link, social.tooltip);
		}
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
				cls: 'cr-pp-person cr-pp-union-partner',
				attr: { type: 'button', 'aria-label': union.partner.name },
			});
			avatar(button, union.partner, 'cr-pp-mini');
			const info = row.createDiv({ cls: 'cr-pp-union-info' });
			info.createDiv({ cls: 'cr-pp-person-name', text: union.partner.name });
			button.addEventListener('click', () => actions.onOpenRelative?.(union.partner.crId));
			setTooltip(button, union.partner.name);
			row.addEventListener('click', () => actions.onOpenRelative?.(union.partner.crId));
			button.addEventListener('click', (event) => event.stopPropagation());
			{
				if (union.typeLabel) info.createDiv({ cls: 'cr-pp-union-type', text: union.typeLabel });
				if (union.dates) info.createDiv({ cls: 'cr-pp-union-dates', text: union.dates });
				if (union.children.length > 0) {
					const children = info.createDiv({
						cls: 'cr-pp-union-children',
						attr: { role: 'group', 'aria-label': 'Filhos com ' + union.partner.name },
					});
					for (const child of union.children) {
						const childButton = children.createDiv({
							cls: 'cr-pp-union-child',
							attr: { role: 'button', tabindex: '0', 'aria-label': child.name },
						});
						const childAvatar = avatar(childButton, child, 'cr-pp-mini');
						childAvatar.setAttribute('aria-hidden', 'true');
						setTooltip(childButton, child.name);
						const openChild = (event: Event): void => {
							event.preventDefault();
							event.stopPropagation();
							actions.onOpenRelative?.(child.crId);
						};
						childButton.addEventListener('click', openChild);
						childButton.addEventListener('keydown', (event) => {
							if (event.key === 'Enter' || event.key === ' ') openChild(event);
						});
					}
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
			const details = [
				{ text: event.date, location: false },
				{ text: event.place, location: true },
				{ text: event.description, location: false },
			].filter(detail => detail.text);
			if (details.length > 0) {
				const line = item.createDiv({ cls: 'cr-pp-event-detail' });
				details.forEach((detail, index) => {
					if (index > 0) line.appendText(' · ');
					if (detail.location) location(line, detail.text);
					else line.appendText(detail.text);
				});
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

	if (data.documents && data.documents.length > 0) {
		const section = container.createDiv({ cls: 'cr-pp-section cr-pp-documents' });
		section.createDiv({ cls: 'cr-pp-section-title', text: 'Documentos · ' + String(data.documents.length) });
		const list = section.createDiv({ cls: 'cr-pp-document-list' });
		for (const doc of data.documents) {
			const item = list.createEl('button', {
				cls: 'cr-pp-document',
				attr: { type: 'button', 'aria-label': 'Abrir ' + doc.title },
			});
			item.dataset.kind = doc.kind;
			const preview = item.createSpan({ cls: 'cr-pp-document-preview', attr: { 'aria-hidden': 'true' } });
			const fallback = (): void => {
				const name = doc.kind === 'image' ? 'image' : doc.kind === 'file' ? 'file' : 'file-text';
				setIcon(preview, getIcon(name) ? name : 'file');
				preview.createSpan({
					cls: 'cr-pp-document-kind',
					text: doc.kind === 'pdf' ? 'PDF' : doc.kind === 'note' ? 'Nota' : doc.kind === 'image' ? 'Imagem' : 'Arquivo',
				});
			};
			if (doc.thumbnailUrl) {
				const img = preview.createEl('img', { attr: { src: doc.thumbnailUrl, alt: '', loading: 'lazy' } });
				img.addEventListener('error', () => {
					img.remove();
					fallback();
				});
			} else fallback();
			item.createSpan({ cls: 'cr-pp-document-title', text: doc.title });
			setTooltip(item, doc.title);
			item.addEventListener('click', () => actions.onOpenDocument?.(doc.path));
		}
	}

	if (data.tasks.length > 0) {
		const doneCount = data.tasks.filter(task => task.done).length;
		const section = container.createDiv({ cls: 'cr-pp-section cr-pp-tasks' });
		const title = section.createDiv({ cls: 'cr-pp-section-title cr-pp-task-title', text: 'Pendências' });
		title.createSpan({ cls: 'cr-pp-task-count', text: String(doneCount) + ' de ' + String(data.tasks.length) });
		const list = section.createEl('ul', { cls: 'cr-pp-list cr-pp-task-list' });
		const tasks = [...data.tasks.filter(task => !task.done), ...data.tasks.filter(task => task.done)];
		for (const task of tasks) {
			const item = list.createEl('li', {
				cls: 'task-list-item ' + (task.done ? 'is-done' : 'is-open'),
				attr: { 'data-task': task.done ? 'x' : ' ', 'data-done': String(task.done) },
			});
			const label = item.createEl('label', { cls: 'cr-pp-task' });
			const checkbox = label.createEl('input', { cls: 'task-list-item-checkbox', attr: { type: 'checkbox' } });
			checkbox.checked = task.done;
			checkbox.disabled = !actions.onToggleTask || task.lineIndex === undefined;
			label.createSpan({ cls: 'cr-pp-task-text', text: task.text });
			checkbox.addEventListener('change', () => {
				checkbox.disabled = true;
				actions.onToggleTask?.(task, checkbox.checked);
			});
		}
	}
}
