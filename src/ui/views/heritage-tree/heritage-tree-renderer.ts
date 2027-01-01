/**
 * MyHeritage-inspired heritage tree renderer (family / pedigree / fan).
 * Portuguese (pt-BR) chrome labels match the reference screenshots.
 */

import { roundedPolyline } from './heritage-connectors';
import { presumedDeceasedByAge } from './heritage-dates';
import { kinshipLabel } from './heritage-kinship';
import { fillSilhouette, markAvatarSex, normalizeHeritageSex, sexClass, silhouetteDataUri } from './heritage-sex';
import { getIcon, Platform, setIcon, setTooltip } from 'obsidian';
import type { HeritagePersonCard, HeritagePlaceholder, HeritageTreeModel, HeritageTreeViewMode } from './types';
import { formatLifeLabel } from './heritage-tree-model';
import { formatFanLifeLabel, pedigreeDateSlots } from './heritage-dates';
import { layoutPedigree } from './heritage-pedigree';
import { layoutDescendants } from './heritage-descendants';
import { avatarInitials } from './heritage-avatar';
import {
	searchHeritagePeople,
	type HeritageSearchController,
} from './heritage-search';
import {
	fitText,
	heritageSpacingCssVars,
	heritageSpacingMetrics,
	normalizeHeritageSpacing,
	splitPersonName,
	layoutFamilyUnits,
	type FamilyLayoutLink,
	type FamilyLayoutUnit,
	type HeritageSpacing,
} from './heritage-layout';
import {
	HERITAGE_ZOOM_MAX,
	HERITAGE_ZOOM_MIN,
	HERITAGE_ZOOM_BUTTON_FACTOR,

	type HeritagePanZoomState,
	heritageWheelGesture,
	panBy,
	zoomAtCenter,
	zoomAtPoint,
} from './heritage-zoom';

export interface HeritageTreeRendererCallbacks {
	onSelectPerson?: (crId: string, options?: { newTab?: boolean }) => void;
	onFocusPerson?: (crId: string) => void;
	onChangeView?: (view: HeritageTreeViewMode) => void;
	onChangeGenerations?: (generations: number) => void;
	onSearch?: () => void;
	onHome?: () => void;
}

/** Shared two-line names and reserved date slots for horizontal and descending trees. */
function renderPedigreeName(text: HTMLElement, name: string, generation: number): HTMLElement {
	const el = text.createDiv({ cls: 'cr-ht-pedigree-name' });
	el.setAttribute('title', name);
	if (generation >= 4) {
		el.setText(name);
	} else {
		const { given, surnames } = splitPersonName(name);
		el.createDiv({ cls: 'cr-ht-pedigree-given', text: given || name });
		const surname = el.createDiv({ cls: 'cr-ht-pedigree-surname', text: surnames });
		if (!surnames) surname.setAttribute('aria-hidden', 'true');
	}
	return el;
}

function renderPedigreeDates(text: HTMLElement, person: HeritagePersonCard, generation: number): void {
	for (const line of pedigreeDateSlots(person, generation)) {
		const date = text.createDiv({ cls: 'cr-ht-pedigree-date', text: line });
		if (line) date.setAttribute('title', line);
		else date.setAttribute('aria-hidden', 'true');
	}
}

export class HeritageTreeRenderer {
	private static fanSequence = 0;
	private host: HTMLElement;
	private model: HeritageTreeModel | null = null;
	private callbacks: HeritageTreeRendererCallbacks;
	private stageEl: HTMLElement | null = null;
	private viewportEl: HTMLElement | null = null;
	private state: HeritagePanZoomState = { scale: 1, panX: 0, panY: 0 };
	private dragging = false;
	private dragStartX = 0;
	private dragStartY = 0;
	private panStartX = 0;
	private panStartY = 0;
	private lastClickCrId: string | null = null;
	private lastClickAt = 0;
	private spacing: HeritageSpacing;
	private search: HeritageSearchController | null = null;
	private searchInput: HTMLInputElement | null = null;
	private shortcutDoc: Document | null = null;
	private pointerInside = false;
	private animationFrame: number | null = null;
	private highlightTimer: number | null = null;
	private hostShortcutsBound = false;

	private onShortcut = (e: KeyboardEvent): void => {
		if (!this.searchInput || !this.host.isConnected) return;
		if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'f') return;
		const target = e.target as Node | null;
		const inside = !!target && this.host.contains(target);
		const doc = this.host.ownerDocument;
		const active = doc.activeElement;
		const editingElsewhere = !inside && !!active && (
			active.matches('input, textarea, select, [contenteditable="true"]') ||
			!!active.closest('.cm-editor')
		);
		const leaf = this.host.closest('.workspace-leaf');
		const activeFullView = !this.host.hasClass('is-embedded') && !!leaf &&
			leaf.classList.contains('mod-active') && !editingElsewhere &&
			(active === doc.body || !active || leaf.contains(active));
		const hovering = this.pointerInside && !editingElsewhere && (active === doc.body || !active);
		if (!inside && !activeFullView && !hovering) return;
		e.preventDefault();
		e.stopPropagation();
		this.searchInput.focus();
		this.searchInput.select();
	};

	constructor(
		host: HTMLElement,
		callbacks: HeritageTreeRendererCallbacks = {},
		options: { spacing?: string; search?: HeritageSearchController } = {}
	) {
		this.host = host;
		this.callbacks = callbacks;
		this.spacing = normalizeHeritageSpacing(options.spacing);
		this.search = options.search ?? null;
		if (this.search) {
			this.shortcutDoc = this.host.ownerDocument;
			this.shortcutDoc.addEventListener('keydown', this.onShortcut, true);
		}
	}

	setSpacing(spacing: string | undefined): void {
		this.spacing = normalizeHeritageSpacing(spacing);
	}

	private applySpacingVars(): void {
		const vars = heritageSpacingCssVars(this.spacing);
		for (const [name, value] of Object.entries(vars)) {
			this.host.style.setProperty(name, value);
		}
		this.host.dataset.spacing = this.spacing;
	}

	render(model: HeritageTreeModel): void {
		this.model = model;
		this.clearSearchEffects();
		this.host.empty();
		this.host.addClass('cr-heritage-tree');
		this.applySpacingVars();
		if (this.search && !this.hostShortcutsBound) {
			this.hostShortcutsBound = true;
			if (!this.host.hasAttribute('tabindex')) this.host.setAttribute('tabindex', '-1');
			this.host.addEventListener('pointerenter', () => { this.pointerInside = true; });
			this.host.addEventListener('pointerleave', () => { this.pointerInside = false; });
		}

		this.buildChrome(model);
		this.viewportEl = this.host.createDiv({ cls: 'cr-heritage-viewport' });
		this.stageEl = this.viewportEl.createDiv({ cls: 'cr-heritage-stage' });
		this.bindPanZoom(this.viewportEl);

		switch (model.view) {
			case 'pedigree':
				this.renderPedigree(model, this.stageEl);
				break;
			case 'descendants':
				this.renderDescendants(model, this.stageEl);
				break;
			case 'fan':
				this.renderFan(model, this.stageEl);
				break;
			case 'family':
			default:
				this.renderFamily(model, this.stageEl);
				break;
		}

		this.applyTransform();
		const viewport = this.viewportEl;
		requestAnimationFrame(() => {
			if (this.viewportEl !== viewport) return;
			this.fitToView();
		});
	}

	setCallbacks(callbacks: HeritageTreeRendererCallbacks): void {
		this.callbacks = { ...this.callbacks, ...callbacks };
	}

	destroy(): void {
		this.clearSearchEffects();
		this.shortcutDoc?.removeEventListener('keydown', this.onShortcut, true);
		this.shortcutDoc = null;
		this.searchInput = null;
		this.host.empty();
		this.stageEl = null;
		this.viewportEl = null;
		this.model = null;
	}

	zoomIn(): void {
		this.zoomButtons(HERITAGE_ZOOM_BUTTON_FACTOR);
	}

	zoomOut(): void {
		this.zoomButtons(1 / HERITAGE_ZOOM_BUTTON_FACTOR);
	}

	fitToView(): void {
		if (!this.viewportEl || !this.stageEl) return;
		this.cancelCameraAnimation();
		const vb = this.viewportEl.getBoundingClientRect();
		const content = this.stageEl.firstElementChild as HTMLElement | null;
		if (!content) return;
		const cb = content.getBoundingClientRect();
		const unscaledW = cb.width / this.state.scale || content.scrollWidth;
		const unscaledH = cb.height / this.state.scale || content.scrollHeight;
		if (unscaledW < 1 || unscaledH < 1) return;

		const scaleX = vb.width / unscaledW;
		const scaleY = vb.height / unscaledH;
		const fitScale = Math.min(1.2, Math.min(scaleX, scaleY));
		// Always show the whole tree, even if it needs less than the manual zoom minimum.
		this.state.scale = fitScale > 0 ? fitScale : HERITAGE_ZOOM_MIN;
		this.state.panX = (vb.width - unscaledW * this.state.scale) / 2;
		this.state.panY = (vb.height - unscaledH * this.state.scale) / 2;
		this.applyTransform();

		const body = this.host.ownerDocument.body;
		const mobile = Platform.isMobile || body.classList.contains('is-mobile');
		if (mobile && this.model && this.model.view !== 'fan' && this.state.scale < 0.8) {
			const card = Array.from(this.stageEl.querySelectorAll<HTMLElement>('.cr-ht-card[data-cr-id]'))
				.find(el => el.dataset.crId === this.model?.rootCrId);
			if (card) {
				const previous = this.state.scale;
				const vr = this.viewportEl.getBoundingClientRect();
				const cr = card.getBoundingClientRect();
				const x = (cr.left + cr.width / 2 - vr.left - this.state.panX) / previous;
				const y = (cr.top + cr.height / 2 - vr.top - this.state.panY) / previous;
				const scale = 0.85;
				this.state.scale = scale;
				let panX = vb.width / 2 - x * scale;
				let panY = vb.height / 2 - y * scale;
				if (this.model.view === 'pedigree') {
					panX = 12 - (x - cr.width / previous / 2) * scale;
				} else if (this.model.view === 'descendants') {
					panY = 12 - (y - cr.height / previous / 2) * scale;
				}
				this.state.panX = panX;
				this.state.panY = panY;
				this.applyTransform();
			}
		}
	}

	goHome(): void {
		this.state = { scale: 1, panX: 0, panY: 0 };
		this.applyTransform();
		this.fitToView();
		this.callbacks.onHome?.();
	}

	private zoomButtons(factor: number): void {
		this.cancelCameraAnimation();
		if (!this.viewportEl) {
			this.state = zoomAtPoint(this.state, 0, 0, factor);
		} else {
			const vb = this.viewportEl.getBoundingClientRect();
			this.state = zoomAtCenter(this.state, vb.width, vb.height, factor);
		}
		this.applyTransform();
	}

	private applyTransform(): void {
		if (!this.stageEl) return;
		this.stageEl.style.setProperty('--cr-ht-inverse-scale', String(1 / (this.state.scale || 1)));
		this.stageEl.style.transform =
			`translate(${this.state.panX}px, ${this.state.panY}px) scale(${this.state.scale})`;
	}

	private bindPanZoom(viewport: HTMLElement): void {
		viewport.addEventListener('wheel', (e) => {
			e.preventDefault();
			this.cancelCameraAnimation();
			const gesture = heritageWheelGesture(e);
			if (gesture.kind === 'pan') {
				this.state = panBy(this.state, gesture.dx, gesture.dy);
			} else {
				const rect = viewport.getBoundingClientRect();
				const cursorX = e.clientX - rect.left;
				const cursorY = e.clientY - rect.top;
				this.state = zoomAtPoint(this.state, cursorX, cursorY, gesture.factor);
			}
			this.applyTransform();
		}, { passive: false });

		const touches = new Map<number, { x: number; y: number }>();
		let touchMoved = false;
		let suppressClick = false;
		let touchOrigin = { x: 0, y: 0 };
		let baseline = { ...this.state };
		let baseCenter = { x: 0, y: 0 };
		let baseDistance = 0;

		const geometry = () => {
			const points = Array.from(touches.values());
			if (points.length >= 2) {
				return {
					center: { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 },
					distance: Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y),
				};
			}
			return { center: points[0] ? { ...points[0] } : { x: 0, y: 0 }, distance: 0 };
		};
		const resetTouchBaseline = (): void => {
			const g = geometry();
			baseline = { ...this.state };
			baseCenter = g.center;
			baseDistance = g.distance;
		};

		viewport.addEventListener('pointerdown', (e) => {
			this.cancelCameraAnimation();
			if (e.pointerType === 'touch') {
				if (touches.size === 0) {
					touchMoved = false;
					suppressClick = false;
					touchOrigin = { x: e.clientX, y: e.clientY };
				}
				touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
				if (touches.size > 1) {
					touchMoved = true;
					suppressClick = true;
				}
				resetTouchBaseline();
				return;
			}
			if (e.button !== 0) return;
			suppressClick = false;
			const target = e.target as Element | null;
			if (this.search && target && !target.closest('input, select, textarea, button, .cr-ht-card')) {
				this.host.focus({ preventScroll: true });
			}
			if ((e.target as HTMLElement).closest('.cr-ht-card, .cr-ht-placeholder, button, select, input')) {
				return;
			}
			this.dragging = true;
			this.dragStartX = e.clientX;
			this.dragStartY = e.clientY;
			this.panStartX = this.state.panX;
			this.panStartY = this.state.panY;
			viewport.setPointerCapture(e.pointerId);
		});

		viewport.addEventListener('pointermove', (e) => {
			if (e.pointerType === 'touch') {
				if (!touches.has(e.pointerId)) return;
				touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
				if (!touchMoved && Math.hypot(e.clientX - touchOrigin.x, e.clientY - touchOrigin.y) < 8) return;
				touchMoved = true;
				suppressClick = true;
				this.cancelCameraAnimation();
				for (const id of touches.keys()) {
					try {
						if (!viewport.hasPointerCapture(id)) viewport.setPointerCapture(id);
					} catch { /* The pointer may already have ended. */ }
				}
				const g = geometry();
				if (touches.size >= 2 && baseDistance > 0) {
					let scale = baseline.scale * (g.distance / baseDistance);
					scale = Math.min(HERITAGE_ZOOM_MAX, Math.max(Math.min(HERITAGE_ZOOM_MIN, baseline.scale), scale));
					const rect = viewport.getBoundingClientRect();
					const worldX = (baseCenter.x - rect.left - baseline.panX) / baseline.scale;
					const worldY = (baseCenter.y - rect.top - baseline.panY) / baseline.scale;
					this.state = {
						scale,
						panX: g.center.x - rect.left - worldX * scale,
						panY: g.center.y - rect.top - worldY * scale,
					};
				} else {
					this.state = {
						scale: baseline.scale,
						panX: baseline.panX + g.center.x - baseCenter.x,
						panY: baseline.panY + g.center.y - baseCenter.y,
					};
				}
				if (e.cancelable) e.preventDefault();
				this.applyTransform();
				return;
			}
			if (!this.dragging) return;
			this.state.panX = this.panStartX + (e.clientX - this.dragStartX);
			this.state.panY = this.panStartY + (e.clientY - this.dragStartY);
			this.applyTransform();
		});

		const endTouch = (e: PointerEvent): void => {
			if (!touches.has(e.pointerId)) return;
			touches.delete(e.pointerId);
			if (e.type === 'pointercancel') suppressClick = true;
			resetTouchBaseline();
		};
		viewport.addEventListener('pointerup', (e) => {
			if (e.pointerType === 'touch') {
				endTouch(e);
				return;
			}
			this.dragging = false;
		});
		viewport.addEventListener('pointercancel', (e) => {
			if (e.pointerType === 'touch') endTouch(e);
			else this.dragging = false;
		});
		viewport.addEventListener('lostpointercapture', (e) => {
			if (e.target === viewport && e.pointerType === 'touch') endTouch(e);
		});
		viewport.addEventListener('click', (e) => {
			if (suppressClick && e.detail !== 0) {
				e.preventDefault();
				e.stopPropagation();
				suppressClick = false;
			}
		}, true);
		// Prevent Safari from zooming the whole page while pinching inside the tree.
		for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
			viewport.addEventListener(type, (e) => e.preventDefault(), { passive: false });
		}
	}

	private buildChrome(model: HeritageTreeModel): void {
		const chrome = this.host.createDiv({ cls: 'cr-heritage-chrome' });

		if (this.search) {
			this.buildSearch(chrome);
		} else {
			const searchBtn = chrome.createEl('button', {
				cls: 'cr-heritage-tool-btn',
				attr: { type: 'button', 'aria-label': 'Procurar uma pessoa' },
			});
			setIcon(searchBtn, 'search');
			setTooltip(searchBtn, 'Procurar uma pessoa', { placement: 'bottom' });
			searchBtn.addEventListener('click', () => this.callbacks.onSearch?.());
		}

		const right = chrome.createDiv({ cls: 'cr-heritage-chrome-right' });

		if (this.search) {
			const nav = right.createDiv({ cls: 'cr-heritage-nav' });
			const home = nav.createEl('button', {
				cls: 'cr-heritage-nav-btn cr-heritage-home-btn',
				attr: { type: 'button' },
			});
			const defaultId = this.search.getDefault?.() ?? null;
			const defaultPerson = defaultId
				? this.search.getPeople().find(person => person.crId === defaultId)
				: undefined;
			const fullName = defaultPerson?.name?.trim() || '';
			const firstName = splitPersonName(fullName).given || fullName || 'Raiz';
			const tip = fullName ? 'Focar em ' + fullName : 'Voltar para a raiz padrão';
			home.setAttribute('aria-label', tip);
			const avatar = home.createSpan({ cls: 'cr-heritage-home-avatar', attr: { 'aria-hidden': 'true' } });
			const avatarUrl = defaultId ? this.search.getAvatarUrl?.(defaultId) : null;
			markAvatarSex(avatar, defaultPerson?.sex);
			if (avatarUrl) {
				const img = avatar.createEl('img', { attr: { src: avatarUrl, alt: '' } });
				img.addEventListener('error', () => {
					img.remove();
					if (!avatar.querySelector('.cr-sex-silhouette')) fillSilhouette(avatar, defaultPerson?.sex);
				});
			} else {
				fillSilhouette(avatar, defaultPerson?.sex);
			}
			home.createSpan({ cls: 'cr-heritage-home-name', text: firstName });
			setTooltip(home, tip, { placement: 'bottom' });
			home.disabled = !defaultId;
			home.addEventListener('click', () => this.search?.goToDefault());
		}

		const switcher = right.createDiv({
			cls: 'cr-heritage-switcher',
			attr: { role: 'group', 'aria-label': 'Visualização da árvore' },
		});
		const modes: Array<{ id: HeritageTreeViewMode; label: string; icon: string; fallback: string }> = [
			{ id: 'family', label: 'Árvore', icon: 'network', fallback: 'users' },
			{ id: 'pedigree', label: 'Linhagem', icon: 'list-tree', fallback: 'git-fork' },
			{ id: 'fan', label: 'Leque', icon: 'chart-pie', fallback: 'pie-chart' },
			{ id: 'descendants', label: 'Descendentes', icon: 'git-branch', fallback: 'users' },
		];
		for (const mode of modes) {
			const active = model.view === mode.id;
			const btn = switcher.createEl('button', {
				cls: 'cr-heritage-switcher-btn' + (active ? ' is-active' : ''),
				attr: {
					type: 'button',
					'aria-label': mode.label,
					'aria-pressed': String(active),
				},
			});
			const icon = getIcon(mode.icon) ? mode.icon : mode.fallback;
			if (getIcon(icon)) {
				setIcon(btn, icon);
				btn.querySelector('svg')?.setAttribute('aria-hidden', 'true');
			} else {
				btn.textContent = mode.label;
			}
			btn.createSpan({ cls: 'cr-heritage-switcher-label', text: mode.label, attr: { 'aria-hidden': 'true' } });
			setTooltip(btn, mode.label, { placement: 'bottom' });
			btn.addEventListener('click', () => this.callbacks.onChangeView?.(mode.id));
		}

		this.host.createDiv({
			cls: 'cr-heritage-counter',
			text: String(model.visibleCount) + ' de ' + String(model.totalPeople) + ' pessoas',
		});

	}

	private buildSearch(parent: HTMLElement): void {
		const search = this.search;
		if (!search) return;
		const wrap = parent.createDiv({ cls: 'cr-heritage-search' });

		const field = wrap.createDiv({ cls: 'cr-heritage-search-field' });
		const searchIcon = field.createSpan({ cls: 'cr-heritage-search-icon', attr: { 'aria-hidden': 'true' } });
		setIcon(searchIcon, 'search');
		field.addEventListener('mousedown', (e) => {
			if (e.target === input || e.button !== 0) return;
			e.preventDefault();
			input.focus({ preventScroll: true });
		});
		field.addEventListener('click', () => {
			if (field.ownerDocument.activeElement !== input) input.focus({ preventScroll: true });
		});
		const input = field.createEl('input', {
			cls: 'cr-heritage-search-input',
			attr: {
				type: 'text',
				placeholder: 'Buscar pessoa…',
				'aria-label': 'Buscar pessoa',
				autocomplete: 'off',
				role: 'combobox',
				'aria-autocomplete': 'list',
				'aria-expanded': 'false',
			},
		});
		this.searchInput = input;
		const kbd = field.createEl('kbd', {
			cls: 'cr-heritage-search-kbd',
			text: Platform.isMacOS ? '⌘F' : 'Ctrl F',
			attr: { 'aria-hidden': 'true' },
		});
		const updateKbd = () => {
			kbd.hidden = this.host.ownerDocument.activeElement === input || input.value.length > 0;
		};
		input.addEventListener('input', updateKbd);
		input.addEventListener('focus', () => { kbd.hidden = true; });
		input.addEventListener('blur', () => { kbd.hidden = input.value.length > 0; });
		input.addEventListener('keyup', updateKbd);
		const list = wrap.createDiv({ cls: 'cr-heritage-search-results', attr: { role: 'listbox' } });
		list.hidden = true;
		let results: ReturnType<typeof searchHeritagePeople> = [];
		let activeIndex = 0;

		const close = () => {
			list.hidden = true;
			input.setAttribute('aria-expanded', 'false');
		};
		const choose = (index: number) => {
			const person = results[index];
			if (!person) return;
			input.value = '';
			close();
			this.host.focus({ preventScroll: true });
			if (search.selectSearchResult) search.selectSearchResult(person.crId);
			else search.select(person.crId);
		};
		const draw = () => {
			list.empty();
			if (input.value.trim().length < 2) {
				results = [];
				close();
				return;
			}
			results = searchHeritagePeople(search.getPeople(), input.value);
			activeIndex = 0;
			if (results.length === 0) {
				list.createDiv({ cls: 'cr-heritage-search-empty', text: 'Nenhuma pessoa encontrada' });
			}
			results.forEach((person, index) => {
				const item = list.createEl('button', {
					cls: `cr-heritage-search-result${index === activeIndex ? ' is-active' : ''}`,
					attr: { type: 'button', role: 'option', 'aria-selected': String(index === activeIndex) },
				});
				const avatar = item.createSpan({ cls: 'cr-heritage-search-avatar', attr: { 'aria-hidden': 'true' } });
				markAvatarSex(avatar, person.sex);
				const url = search.getAvatarUrl?.(person.crId)
					?? this.model?.people.find(p => p.crId === person.crId)?.avatarUrl;
				if (url) {
					const img = avatar.createEl('img', { attr: { src: url, alt: '' } });
					img.addEventListener('error', () => {
						img.remove();
						if (!avatar.querySelector('.cr-sex-silhouette')) fillSilhouette(avatar, person.sex);
					});
				} else {
					fillSilhouette(avatar, person.sex);
				}
				item.createSpan({ cls: 'cr-heritage-search-name', text: person.name });
				const relation = kinshipLabel(this.model?.people ?? [], this.search?.getDefault?.() ?? null, person.crId);
				if (relation) {
					const rel = item.createSpan({ cls: 'cr-heritage-search-kin', text: relation });
					if (/padrasto|madrasta|entead|cunhad|sogro|sogra|afinidade|ex-|meio-|genro|nora/i.test(relation)) {
						rel.createSpan({ cls: 'cr-kin-badge', text: 'afinidade' });
					}
				}
				const card = {
					birthYear: null,
					deathYear: null,
					birthDate: person.birthDate ? String(person.birthDate) : null,
					deathDate: person.deathDate ? String(person.deathDate) : null,
					isLiving: (person.cr_living === true || (person.cr_living !== false && !person.deathDate)) && !presumedDeceasedByAge(person.birthDate ? String(person.birthDate) : null, person.deathDate ? String(person.deathDate) : null),
				} as HeritagePersonCard;
				const years = formatFanLifeLabel(card);
				if (years) item.createSpan({ cls: 'cr-heritage-search-years', text: years });
				item.addEventListener('mousedown', (e) => e.preventDefault());
				item.addEventListener('click', () => choose(index));
			});
			list.hidden = false;
			input.setAttribute('aria-expanded', 'true');
		};

		input.addEventListener('input', draw);
		input.addEventListener('focus', () => { if (input.value.trim()) draw(); });
		list.addEventListener('pointerdown', (e) => {
			if ((e.target as Element | null)?.closest('.cr-heritage-search-result')) e.preventDefault();
		});
		input.addEventListener('blur', (e) => {
			const next = e.relatedTarget as Node | null;
			if (next && list.contains(next)) return;
			// Touch browsers can blur the input before delivering the result's click.
			window.setTimeout(() => {
				if (this.searchInput !== input || input.ownerDocument.activeElement !== input) close();
			}, 200);
		});
		input.addEventListener('keydown', (e) => {
			if (e.isComposing) return;
			if (e.key === 'Enter') {
				e.preventDefault();
				e.stopPropagation();
				if (input.value.trim()) {
					if (list.hidden) draw();
					if (!list.hidden) choose(activeIndex);
				}
			} else if (e.key === 'Escape') {
				e.preventDefault();
				e.stopPropagation();
				input.value = '';
				results = [];
				list.empty();
				close();
			} else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && input.value.trim().length >= 2) {
				e.preventDefault();
				e.stopPropagation();
				if (list.hidden) {
					draw();
					return;
				}
				if (results.length === 0) return;
				activeIndex = (activeIndex + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
				Array.from(list.querySelectorAll('.cr-heritage-search-result')).forEach((item, i) => {
					item.classList.toggle('is-active', i === activeIndex);
					item.setAttribute('aria-selected', String(i === activeIndex));
					if (i === activeIndex) item.scrollIntoView({ block: 'nearest' });
				});
			}
		});
	}

	/** Move the camera to a family card with animation and highlight it briefly. */
	centerOnPerson(crId: string): void {
		const win = this.host.ownerDocument.defaultView ?? window;
		const start = () => {
			if (!this.viewportEl || !this.stageEl || !this.model) return;
			const candidates = Array.from(this.stageEl.querySelectorAll<HTMLElement | SVGElement>(
				'.cr-ht-card[data-cr-id], .cr-ht-fan-root-circle[data-cr-id], .cr-ht-fan-segment[data-cr-id]'
			));
			const card = candidates.find(c => c.getAttribute('data-cr-id') === crId);
			if (!card) return;

			this.cancelCameraAnimation();
			const vb = this.viewportEl.getBoundingClientRect();
			const cb = card.getBoundingClientRect();
			const currentScale = this.state.scale || 1;
			const localX = (cb.left + cb.width / 2 - vb.left - this.state.panX) / currentScale;
			const localY = (cb.top + cb.height / 2 - vb.top - this.state.panY) / currentScale;
			const targetScale = Math.max(currentScale, 1);
			const from = { ...this.state };
			const to: HeritagePanZoomState = {
				scale: targetScale,
				panX: vb.width / 2 - localX * targetScale,
				panY: vb.height / 2 - localY * targetScale,
			};

			this.stageEl.querySelectorAll('.is-search-highlight').forEach(el => el.classList.remove('is-search-highlight'));
			card.classList.add('is-search-highlight');
			if (this.highlightTimer !== null) win.clearTimeout(this.highlightTimer);
			this.highlightTimer = win.setTimeout(() => {
				card.classList.remove('is-search-highlight');
				this.highlightTimer = null;
			}, 3500);

			const reduceMotion = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
			if (reduceMotion) {
				this.state = to;
				this.applyTransform();
				return;
			}
			const started = win.performance.now();
			const duration = 550;
			const step = (now: number) => {
				const t = Math.min(1, Math.max(0, (now - started) / duration));
				const eased = 1 - Math.pow(1 - t, 3);
				this.state = {
					scale: from.scale + (to.scale - from.scale) * eased,
					panX: from.panX + (to.panX - from.panX) * eased,
					panY: from.panY + (to.panY - from.panY) * eased,
				};
				this.applyTransform();
				if (t < 1) {
					this.animationFrame = win.requestAnimationFrame(step);
				} else {
					this.animationFrame = null;
				}
			};
			this.animationFrame = win.requestAnimationFrame(step);
		};
		// Wait for the initial fit and the family layout.
		win.requestAnimationFrame(() => win.requestAnimationFrame(start));
	}

	private cancelCameraAnimation(): void {
		if (this.animationFrame !== null) {
			const win = this.host.ownerDocument.defaultView ?? window;
			win.cancelAnimationFrame(this.animationFrame);
			this.animationFrame = null;
		}
	}

	private clearSearchEffects(): void {
		this.cancelCameraAnimation();
		if (this.highlightTimer !== null) {
			const win = this.host.ownerDocument.defaultView ?? window;
			win.clearTimeout(this.highlightTimer);
			this.highlightTimer = null;
		}
	}

	private handleCardActivate(crId: string, event?: { metaKey?: boolean; ctrlKey?: boolean }): void {
		if (event && (event.metaKey || event.ctrlKey)) {
			this.lastClickCrId = null;
			this.lastClickAt = 0;
			this.callbacks.onSelectPerson?.(crId, { newTab: true });
			return;
		}
		const now = Date.now();
		const isDouble = this.lastClickCrId === crId && now - this.lastClickAt < 400;
		this.lastClickCrId = crId;
		this.lastClickAt = now;

		if (isDouble) {
			this.callbacks.onFocusPerson?.(crId);
			return;
		}
		this.callbacks.onSelectPerson?.(crId);
	}

	private createPersonCard(parent: HTMLElement, card: HeritagePersonCard, opts?: { showDates?: boolean; compact?: boolean }): HTMLElement {
		const showDates = opts?.showDates !== false;
		const el = parent.createDiv({
			cls: [
				'cr-ht-card',
				card.sex === 'M' ? 'is-male' : '',
				card.sex === 'F' ? 'is-female' : '',
				`branch-${card.branch}`,
				opts?.compact ? 'is-compact' : '',
			].filter(Boolean).join(' '),
		});
		el.dataset.crId = card.crId;
		el.setAttribute('role', 'button');
		el.setAttribute('tabindex', '0');
		el.setAttribute('aria-label', card.name);

		const avatar = el.createDiv({ cls: 'cr-ht-avatar' });
		markAvatarSex(avatar, card.sex);
		if (card.avatarUrl) {
			const img = avatar.createEl('img', { attr: { src: card.avatarUrl, alt: '' } });
			img.addEventListener('error', () => {
				img.remove();
				if (!avatar.querySelector('.cr-sex-silhouette')) fillSilhouette(avatar, card.sex);
			});
		} else {
			fillSilhouette(avatar, card.sex);
		}
		if (card.isLiving) {
			avatar.createDiv({ cls: 'cr-ht-living-dot' });
		}

		const text = el.createDiv({ cls: 'cr-ht-card-text' });
		const { given, surnames } = splitPersonName(card.name);
		const nameEl = text.createDiv({ cls: 'cr-ht-card-name' });
		nameEl.createDiv({ cls: 'cr-ht-card-given', text: given || card.name });
		if (surnames) {
			nameEl.createDiv({ cls: 'cr-ht-card-surname', text: surnames });
		}
		const life = formatLifeLabel(card);
		el.setAttribute('title', life ? `${card.name} (${life})` : card.name);
		if (showDates) {
			// Use the full card width so complete dates and ages remain readable.
			const datesEl = el.createDiv({ cls: 'cr-ht-card-dates', text: life });
			if (life) datesEl.setAttribute('title', life);
			else datesEl.setAttribute('aria-hidden', 'true');
		}
		if (showDates) {
			const name = el.querySelector<HTMLElement>('.cr-ht-card-name');
			if (name && !name.querySelector('.cr-ht-card-surname')) {
				name.createDiv({ cls: 'cr-ht-card-surname', attr: { 'aria-hidden': 'true' } });
			}
		}
		if (showDates) {
			el.removeAttribute('title');
			setTooltip(el, life ? card.name + ' (' + life + ')' : card.name);
		}

		el.addEventListener('click', (e) => {
			e.stopPropagation();
			this.handleCardActivate(card.crId, e);
		});
		el.addEventListener('keydown', (e) => {
			if (e.key === 'Enter' || e.key === ' ') {
				e.preventDefault();
				this.handleCardActivate(card.crId);
			}
		});
		return el;
	}

	private createPlaceholder(parent: HTMLElement, placeholder: HeritagePlaceholder): HTMLElement {
		const el = parent.createDiv({
			cls: `cr-ht-placeholder branch-${placeholder.branch}`,
		});
		el.createSpan({
			text: placeholder.kind === 'father' ? '+ Adic. pai' : '+ Adic. mãe',
		});
		return el;
	}

	/**
	 * Family view: ancestors above, root/spouses mid, descendants below.
	 * Couples side-by-side with union marker; elbow connectors to children.
	 */
	private renderFamily(model: HeritageTreeModel, stage: HTMLElement): void {
		const root = stage.createDiv({ cls: 'cr-ht-family' });
		const byGen = new Map<number, HeritagePersonCard[]>();
		for (const person of model.people) {
			const list = byGen.get(person.generation) ?? [];
			list.push(person);
			byGen.set(person.generation, list);
		}

		const gens = [...byGen.keys()].sort((a, b) => a - b);
		const connectors = root.createDiv({ cls: 'cr-ht-connectors' });
		const rowsHost = root.createDiv({ cls: 'cr-ht-family-rows' });
		const coupleAnchors: Array<{
			parentIds: string[];
			el: HTMLElement;
			generation: number;
		}> = [];
		const units: FamilyUnit[] = [];
		const rows = new Map<number, HTMLElement>();
		let unitSeq = 0;

		for (const gen of gens) {
			const row = rowsHost.createDiv({
				cls: 'cr-ht-family-row',
				attr: { 'data-generation': String(gen) },
			});
			rows.set(gen, row);
			const people = (byGen.get(gen) ?? []).sort((a, b) => {
				if (a.sosa !== b.sosa) return a.sosa - b.sosa;
				return a.name.localeCompare(b.name, 'pt');
			});

			const rendered = new Set<string>();
			for (const person of people) {
				if (rendered.has(person.crId)) continue;
				const couple = row.createDiv({ cls: 'cr-ht-couple' });

				const spouses = people.filter(p =>
					!rendered.has(p.crId) &&
					p.crId !== person.crId &&
					(person.spouseCrIds.includes(p.crId) || p.spouseCrIds.includes(person.crId))
				);

				if (spouses.length > 0) {
					const sexRank = (sex: string) => sex === 'M' ? 0 : sex === 'F' ? 2 : 1;
					const members = spouses.length === 1
						? [person, ...spouses].sort((a, b) => sexRank(a.sex) - sexRank(b.sex) || a.name.localeCompare(b.name, 'pt'))
						: [...spouses.slice(0, Math.ceil(spouses.length / 2)), person, ...spouses.slice(Math.ceil(spouses.length / 2))];
					members.forEach((member, index) => {
						if (index > 0) {
							const link = couple.createDiv({ cls: 'cr-ht-couple-link' });
							const prev = members[index - 1];
							link.dataset.pair = prev.crId + '|' + member.crId;
							const status = unionStatus(prev, member);
							if (status === 'divorced' || status === 'separated' || status === 'annulled') link.addClass('is-former');
						}
						this.createPersonCard(couple, member, { compact: true });
						rendered.add(member.crId);
					});
					coupleAnchors.push({
						parentIds: members.map(member => member.crId),
						el: couple,
						generation: gen,
					});
					units.push({ id: 'u' + String(unitSeq++), el: couple, generation: gen, members, order: Math.min(...members.map(member => member.sosa)) });
				} else {
					this.createPersonCard(couple, person, { compact: true });
					rendered.add(person.crId);
					coupleAnchors.push({
						parentIds: [person.crId],
						el: couple,
						generation: gen,
					});
					units.push({ id: `u${unitSeq++}`, el: couple, generation: gen, members: [person], order: person.sosa });

					const minGen = gens[0] ?? 0;
					if (gen === minGen) {
						const missingFather = !person.fatherCrId ||
							!model.people.some(p => p.crId === person.fatherCrId);
						const missingMother = !person.motherCrId ||
							!model.people.some(p => p.crId === person.motherCrId);
						if (missingFather || missingMother) {
							const phRow = couple.createDiv({ cls: 'cr-ht-inline-placeholders' });
							if (missingFather) {
								this.createPlaceholder(phRow, {
									kind: 'father',
									childCrId: person.crId,
									generation: gen - 1,
									sosa: person.sosa * 2,
									branch: person.branch,
								});
							}
							if (missingMother) {
								this.createPlaceholder(phRow, {
									kind: 'mother',
									childCrId: person.crId,
									generation: gen - 1,
									sosa: person.sosa * 2 + 1,
									branch: person.branch,
								});
							}
						}
					}
				}
			}
		}

		const layout = () => {
			this.positionFamilyUnits(root, rowsHost, rows, units, model);
			this.drawFamilyConnectors(root, connectors, model, coupleAnchors);
		};
		layout();
		requestAnimationFrame(layout);
	}

	/**
	 * Place each couple/single unit so parents sit centered above their children,
	 * with at least `unitGap` between neighboring units.
	 */
	private positionFamilyUnits(
		familyRoot: HTMLElement,
		rowsHost: HTMLElement,
		rows: Map<number, HTMLElement>,
		units: FamilyUnit[],
		model: HeritageTreeModel
	): void {
		if (units.length === 0) return;
		const metrics = heritageSpacingMetrics(this.spacing);
		const unitOfPerson = new Map<string, FamilyUnit>();
		for (const unit of units) {
			for (const m of unit.members) unitOfPerson.set(m.crId, unit);
		}

		const birthOrderValue = (unit: FamilyUnit): number => {
			const blood = unit.members.find(member => member.fatherCrId || member.motherCrId) ?? unit.members[0];
			const raw = String(blood?.birthDate || blood?.birthYear || '').trim();
			if (!raw) return 99_999_999;
			const br = raw.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{3,4})/);
			if (br && !/^\d{3,4}/.test(raw)) return Number(br[3]) * 10000 + Number(br[2]) * 100 + Number(br[1]);
			const iso = raw.match(/(\d{3,4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/);
			if (!iso) return 99_999_999;
			return Number(iso[1]) * 10000 + (iso[2] ? Number(iso[2]) : 0) * 100 + (iso[3] ? Number(iso[3]) : 0);
		};

		const layoutUnits: FamilyLayoutUnit[] = units.map(u => ({
			id: u.id,
			generation: u.generation,
			width: u.el.offsetWidth || metrics.cardWidth,
			order: birthOrderValue(u),
		}));

		const links: FamilyLayoutLink[] = [];
		const linked = new Set<string>();
		for (const unit of units) {
			for (const member of unit.members) {
				const parentIds = [member.fatherCrId, member.motherCrId].filter((x): x is string => !!x);
				for (const pid of parentIds) {
					const parentUnit = unitOfPerson.get(pid);
					if (!parentUnit || parentUnit === unit) continue;
					if (parentUnit.generation !== unit.generation - 1) continue;
					const key = `${parentUnit.id}>${unit.id}`;
					if (linked.has(key)) continue;
					linked.add(key);
					links.push({ parentId: parentUnit.id, childId: unit.id });
				}
			}
		}
		// Children of a couple via childrenCrIds (covers missing father/mother ids).
		for (const unit of units) {
			for (const member of unit.members) {
				for (const childId of member.childrenCrIds) {
					const childUnit = unitOfPerson.get(childId);
					if (!childUnit || childUnit === unit) continue;
					if (childUnit.generation !== unit.generation + 1) continue;
					const key = `${unit.id}>${childUnit.id}`;
					if (linked.has(key)) continue;
					linked.add(key);
					links.push({ parentId: unit.id, childId: childUnit.id });
				}
			}
		}

		const unitById = new Map(units.map(u => [u.id, u]));
		for (const link of links) {
			const parent = unitById.get(link.parentId);
			const child = unitById.get(link.childId);
			if (!parent || !child || child.members.length !== 2) continue;
			child.initialMembers ??= [...child.members];
			const related = child.initialMembers.map(m => parent.members.some(p =>
				m.fatherCrId === p.crId || m.motherCrId === p.crId || p.childrenCrIds.includes(m.crId)
			));
			if (related[0] && !related[1]) link.childSide = 'left';
			if (related[1] && !related[0]) link.childSide = 'right';
		}

		const result = layoutFamilyUnits(layoutUnits, links, metrics.unitGap);
		familyRoot.addClass('is-positioned');
		rowsHost.style.width = `${Math.ceil(result.width)}px`;
		for (const row of rows.values()) {
			row.style.width = `${Math.ceil(result.width)}px`;
			let h = 0;
			for (const unit of units) {
				if (rows.get(unit.generation) === row) h = Math.max(h, unit.el.offsetHeight);
			}
			if (h > 0) row.style.height = `${h}px`;
		}
		// Turn each couple toward the families of its partners, so each partner
		// faces the parent side from which their connector arrives.
		for (const unit of units) {
			if (unit.members.length !== 2) continue;
			const parentCenter = (person: HeritagePersonCard): number | null => {
				const parentIds = new Set<string>();
				if (person.fatherCrId) parentIds.add(person.fatherCrId);
				if (person.motherCrId) parentIds.add(person.motherCrId);
				for (const other of units) {
					if (other.generation !== unit.generation - 1) continue;
					for (const member of other.members) {
						if (member.childrenCrIds.includes(person.crId)) parentIds.add(member.crId);
					}
				}
				const centers: number[] = [];
				const seenParents = new Set<string>();
				for (const id of parentIds) {
					const parent = unitOfPerson.get(id);
					if (!parent || parent.generation !== unit.generation - 1 || seenParents.has(parent.id)) continue;
					seenParents.add(parent.id);
					centers.push((result.left.get(parent.id) ?? 0) + parent.el.offsetWidth / 2);
				}
				return centers.length ? centers.reduce((a, b) => a + b, 0) / centers.length : null;
			};
			const [first, second] = unit.members;
			const a = parentCenter(first);
			const b = parentCenter(second);
			if (a === null || b === null || a <= b) continue;
		}

		for (const unit of units) {
			const x = result.left.get(unit.id) ?? 0;
			unit.el.style.left = `${Math.round(x)}px`;
		}
		void model;
	}

	private drawFamilyConnectors(
		familyRoot: HTMLElement,
		layer: HTMLElement,
		model: HeritageTreeModel,
		couples: Array<{ parentIds: string[]; el: HTMLElement; generation: number }>
	): void {
		layer.empty();
		const rootBox = familyRoot.getBoundingClientRect();
		const scale = this.state.scale || 1;

		const cardEls = new Map<string, HTMLElement>();
		familyRoot.querySelectorAll<HTMLElement>('.cr-ht-card[data-cr-id]').forEach(el => {
			const id = el.dataset.crId;
			if (id) cardEls.set(id, el);
		});

		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('class', 'cr-ht-connector-svg');
		svg.style.width = `${familyRoot.scrollWidth}px`;
		svg.style.height = `${familyRoot.scrollHeight}px`;
		layer.appendChild(svg);

		const toLocal = (el: HTMLElement) => {
			const b = el.getBoundingClientRect();
			return {
				x: (b.left - rootBox.left) / scale + b.width / (2 * scale),
				top: (b.top - rootBox.top) / scale,
				bottom: (b.bottom - rootBox.top) / scale,
			};
		};

		for (const couple of couples) {
			const children = model.people.filter(p =>
				p.generation === couple.generation + 1 &&
				couple.parentIds.some(pid =>
					p.fatherCrId === pid || p.motherCrId === pid ||
					(model.people.find(x => x.crId === pid)?.childrenCrIds.includes(p.crId) ?? false)
				)
			);
			if (children.length === 0) continue;

			const links = Array.from(couple.el.querySelectorAll<HTMLElement>('.cr-ht-couple-link'));
			const groups = new Map<HTMLElement | null, HeritagePersonCard[]>();
			for (const child of children) {
				const parents = [child.fatherCrId, child.motherCrId].filter((id): id is string => !!id);
				let link: HTMLElement | null = null;
				for (const candidate of links) {
					const pair = (candidate.dataset.pair || '').split('|');
					if (pair.length === 2 && parents.includes(pair[0]) && parents.includes(pair[1])) {
						link = candidate;
						break;
					}
				}
				if (!link && links.length === 1) link = links[0];
				if (!link && links.length > 1) {
					link = links.find(candidate => {
						const pair = (candidate.dataset.pair || '').split('|');
						return parents.some(id => pair.includes(id));
					}) ?? links[0];
				}
				const list = groups.get(link) ?? [];
				list.push(child);
				groups.set(link, list);
			}

			for (const [link, group] of groups) {
				const originEl = link ?? couple.el;
				const origin = toLocal(originEl);
				let childTop = Infinity;
				for (const child of group) {
					const childEl = cardEls.get(child.crId);
					if (childEl) childTop = Math.min(childTop, toLocal(childEl).top);
				}
				const midY = Number.isFinite(childTop) && childTop > origin.bottom
					? (origin.bottom + childTop) / 2
					: origin.bottom + 18;
				const childCenters: number[] = [];
				for (const child of group) {
					const childEl = cardEls.get(child.crId);
					if (!childEl) continue;
					const c = toLocal(childEl);
					childCenters.push(c.x);
					const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
					path.setAttribute('class', 'cr-ht-connector-path');
					path.setAttribute('d', roundedPolyline([
						{ x: origin.x, y: origin.bottom },
						{ x: origin.x, y: midY },
						{ x: c.x, y: midY },
						{ x: c.x, y: c.top },
					]));
					svg.appendChild(path);
				}
				if (childCenters.length > 1) {
					const minX = Math.min(...childCenters);
					const maxX = Math.max(...childCenters);
					const bar = document.createElementNS('http://www.w3.org/2000/svg', 'path');
					bar.setAttribute('class', 'cr-ht-connector-path');
					bar.setAttribute('d', 'M ' + String(minX) + ' ' + String(midY) + ' L ' + String(maxX) + ' ' + String(midY));
					svg.appendChild(bar);
				}
			}
		}
	}

	/** Pedigree: root on the left, ancestors branching to the right. */
	private renderPedigree(model: HeritageTreeModel, stage: HTMLElement): void {
		const layout = layoutPedigree(model);
		const wrap = stage.createDiv({ cls: 'cr-ht-pedigree' });
		wrap.style.width = String(layout.width) + 'px';
		wrap.style.height = String(layout.height) + 'px';

		const doc = wrap.ownerDocument;
		const NS = 'http://www.w3.org/2000/svg';
		const svg = doc.createElementNS(NS, 'svg');
		svg.setAttribute('class', 'cr-ht-connector-svg cr-ht-pedigree-connectors');
		svg.setAttribute('width', String(layout.width));
		svg.setAttribute('height', String(layout.height));
		svg.setAttribute('viewBox', '0 0 ' + String(layout.width) + ' ' + String(layout.height));
		svg.setAttribute('aria-hidden', 'true');
		for (const connector of layout.connectors) {
			const path = doc.createElementNS(NS, 'path');
			path.setAttribute('class', 'cr-ht-connector-path');
			path.setAttribute('d', connector.d);
			path.setAttribute('data-sosa', String(connector.sosa));
			svg.appendChild(path);
		}
		wrap.appendChild(svg);

		// Ancestor-only links keep the existing kinship calculation on the displayed lineage.
		const lineagePeople = layout.nodes.map(node => ({
			crId: node.person.crId,
			name: node.person.name,
			sex: node.person.sex && node.person.sex !== 'U'
				? node.person.sex
				: node.generation > 0 ? (node.sosa % 2 === 0 ? 'M' : 'F') : node.person.sex,
			fatherCrId: node.person.fatherCrId,
			motherCrId: node.person.motherCrId,
		}));

		for (const node of layout.nodes) {
			const person = node.person;
			const gen = node.generation;
			const size = gen === 0 ? 'root' : gen <= 2 ? 'medium' : gen === 3 ? 'compact' : 'pill';
			const sex = person.sex === 'M' || person.sex === 'F'
				? person.sex
				: (!person.sex || person.sex === 'U') && gen > 0
					? (node.sosa % 2 === 0 ? 'M' : 'F')
					: person.sex;
			const card = this.createPersonCard(wrap, person, { showDates: false });
			card.classList.remove('is-male', 'is-female');
			card.classList.add('cr-ht-pedigree-card', 'pedigree-' + size, 'lineage-' + node.lineage);
			if (sex === 'M') card.classList.add('is-male');
			if (sex === 'F') card.classList.add('is-female');
			card.dataset.sosa = String(node.sosa);
			card.dataset.generation = String(gen);
			card.style.left = String(node.x) + 'px';
			card.style.top = String(node.y) + 'px';
			card.style.width = String(node.width) + 'px';
			card.style.setProperty('--cr-ht-generation-card-height', String(node.height) + 'px');
			card.style.height = 'var(--cr-ht-generation-card-height)';

			const avatar = card.querySelector<HTMLElement>('.cr-ht-avatar');
			if (size === 'pill') {
				avatar?.remove();
			} else {
				avatar?.querySelector('.cr-ht-living-dot')?.remove();
				const img = avatar?.querySelector('img');
				if (avatar && img) {
					img.addEventListener('error', () => {
						img.remove();
						fillSilhouette(avatar, person.sex);
					});
				}
			}
			const kinship = kinshipLabel(lineagePeople, model.rootCrId, person.crId);
			if (kinship) {
				const original = card.getAttribute('title') || person.name;
				card.removeAttribute('title');
				setTooltip(card, original + ' · ' + kinship);
				card.setAttribute('aria-label', person.name + ', ' + kinship);
			}
			const text = card.querySelector<HTMLElement>('.cr-ht-card-text');
			if (text) {
				text.empty();
				const actualSex = normalizeHeritageSex(person.sex);
				const sexIcon = (): HTMLElement | null => {
					if (actualSex !== 'M' && actualSex !== 'F') return null;
					const iconName = actualSex === 'M' ? 'mars' : 'venus';
					const icon = doc.createElement('span');
					icon.className = 'cr-ht-pedigree-sex';
					icon.setAttribute('role', 'img');
					icon.setAttribute('aria-label', actualSex === 'M' ? 'Masculino' : 'Feminino');
					if (getIcon(iconName)) {
						setIcon(icon, iconName);
					} else {
						icon.innerHTML = actualSex === 'M'
							? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="m21 3-6.75 6.75"/><circle cx="10" cy="14" r="6"/></svg>'
							: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15v7"/><path d="M9 19h6"/><circle cx="12" cy="9" r="6"/></svg>';
					}
					icon.querySelector('svg')?.setAttribute('aria-hidden', 'true');
					return icon;
				};
				const nameEl = renderPedigreeName(text, person.name, gen);
				const icon = sexIcon();
				if (gen > 0 && size !== 'pill') {
					const kinshipEl = text.createDiv({ cls: 'cr-ht-pedigree-kinship' });
					kinshipEl.createSpan({ cls: 'cr-ht-pedigree-kinship-label', text: kinship || '' });
					if (kinship) kinshipEl.setAttribute('title', kinship);
					else kinshipEl.setAttribute('aria-hidden', 'true');
					if (icon) kinshipEl.appendChild(icon);
				} else if (icon && gen > 0) {
					text.insertBefore(icon, nameEl);
					text.classList.add('has-inline-sex');
				}
				renderPedigreeDates(text, person, gen);
			}

			if (layout.lastGeneration > 0 && gen === layout.lastGeneration) {
				const label = 'Centralizar Linhagem em ' + person.name;
				const button = wrap.createEl('button', {
					cls: 'cr-ht-pedigree-next',
					attr: {
						type: 'button',
						'aria-label': label,
						'data-reroot': person.crId,
					},
				});
				button.style.left = String(node.x + node.width + 8) + 'px';
				button.style.top = String(node.y + node.height / 2 - 13) + 'px';
				if (getIcon('chevron-right')) setIcon(button, 'chevron-right');
				else button.textContent = '>';
				button.querySelector('svg')?.setAttribute('aria-hidden', 'true');
				setTooltip(button, label);
				button.addEventListener('click', (e) => {
					e.preventDefault();
					e.stopPropagation();
					if (this.search) this.search.select(person.crId);
					else this.callbacks.onFocusPerson?.(person.crId);
				});
			}
		}
	}

	/** Descendants: focused person at the top, descendants below, spouses beside them. */
	private renderDescendants(model: HeritageTreeModel, stage: HTMLElement): void {
		const layout = layoutDescendants(model);
		const wrap = stage.createDiv({ cls: 'cr-ht-pedigree cr-ht-descendants' });
		wrap.style.width = String(layout.width) + 'px';
		wrap.style.height = String(layout.height) + 'px';

		const doc = wrap.ownerDocument;
		const NS = 'http://www.w3.org/2000/svg';
		const svg = doc.createElementNS(NS, 'svg');
		svg.setAttribute('class', 'cr-ht-connector-svg cr-ht-pedigree-connectors');
		svg.setAttribute('width', String(layout.width));
		svg.setAttribute('height', String(layout.height));
		svg.setAttribute('viewBox', '0 0 ' + String(layout.width) + ' ' + String(layout.height));
		svg.setAttribute('aria-hidden', 'true');
		for (const connector of layout.connectors) {
			const path = doc.createElementNS(NS, 'path');
			path.setAttribute('class', 'cr-ht-connector-path' + (connector.former ? ' is-former' : ''));
			path.setAttribute('d', connector.d);
			svg.appendChild(path);
			if (connector.circle) {
				const circle = doc.createElementNS(NS, 'circle');
				circle.setAttribute('class', 'cr-ht-union-circle' + (connector.former ? ' is-former' : ''));
				circle.setAttribute('cx', String(connector.circle.x));
				circle.setAttribute('cy', String(connector.circle.y));
				circle.setAttribute('r', '5');
				svg.appendChild(circle);
			}
		}
		wrap.appendChild(svg);

		for (const node of layout.cards) {
			const person = node.person;
			const gen = node.generation;
			const size = gen === 0 ? 'root' : gen <= 2 ? 'medium' : gen === 3 ? 'compact' : 'pill';
			const card = this.createPersonCard(wrap, person, { showDates: false });
			card.classList.add('cr-ht-pedigree-card', 'pedigree-' + size);
			if (node.spouse) card.classList.add('is-spouse');
			card.dataset.generation = String(gen);
			card.style.left = String(node.x) + 'px';
			card.style.top = String(node.y) + 'px';
			card.style.width = String(node.width) + 'px';
			card.style.setProperty('--cr-ht-generation-card-height', String(node.height) + 'px');
			card.style.height = 'var(--cr-ht-generation-card-height)';

			const avatar = card.querySelector<HTMLElement>('.cr-ht-avatar');
			if (size === 'pill') {
				avatar?.remove();
			} else {
				avatar?.querySelector('.cr-ht-living-dot')?.remove();
				const img = avatar?.querySelector('img');
				if (avatar && img) {
					img.addEventListener('error', () => {
						img.remove();
						fillSilhouette(avatar, person.sex);
					});
				}
			}
			const descendantTitle = card.getAttribute('title') || person.name;
			card.removeAttribute('title');
			setTooltip(card, descendantTitle);
			const text = card.querySelector<HTMLElement>('.cr-ht-card-text');
			if (text) {
				text.empty();
				renderPedigreeName(text, person.name, gen);
				renderPedigreeDates(text, person, gen);
			}

			if (person.crId !== model.rootCrId) {
				const label = 'Centralizar Descendentes em ' + person.name;
				const button = wrap.createEl('button', {
					cls: 'cr-ht-pedigree-next cr-ht-descendants-next',
					attr: {
						type: 'button',
						'aria-label': label,
						'data-reroot': person.crId,
					},
				});
				button.style.left = String(node.x + node.width - 22) + 'px';
				button.style.top = String(node.y + node.height + 3) + 'px';
				const icon = getIcon('chevron-down') ? 'chevron-down' : 'chevron-right';
				if (getIcon(icon)) setIcon(button, icon);
				else button.textContent = 'v';
				button.querySelector('svg')?.setAttribute('aria-hidden', 'true');
				setTooltip(button, label);
				button.addEventListener('click', (e) => {
					e.preventDefault();
					e.stopPropagation();
					if (this.search) this.search.select(person.crId);
					else this.callbacks.onFocusPerson?.(person.crId);
				});
			}
		}
	}

	/** Fan chart: semicircle with root at center-bottom. */
	private renderFan(model: HeritageTreeModel, stage: HTMLElement): void {
		const wrap = stage.createDiv({ cls: 'cr-ht-fan' });
		const metrics = heritageSpacingMetrics(this.spacing);
		const maxGenForSize = Math.max(model.generations, 1);
		const innerR = 84;
		const ringWidth = metrics.fanRingWidth;
		const outerR = innerR + maxGenForSize * ringWidth;
		const pad = 4;
		const size = (outerR + pad) * 2;
		const cx = size / 2;
		const cy = outerR + pad;
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('viewBox', `0 0 ${size} ${cy + 84}`);
		svg.setAttribute('class', 'cr-ht-fan-svg');
		svg.setAttribute('width', String(size));
		svg.setAttribute('height', String(cy + 84));
		wrap.appendChild(svg);

		const bySosa = new Map<number, HeritagePersonCard>();
		// Ancestors come first; enriched spouses reuse their partner's Sosa number.
		for (const person of model.people) {
			if (!bySosa.has(person.sosa)) bySosa.set(person.sosa, person);
		}
		const maxGen = model.generations;

		const root = bySosa.get(1);
		const rootGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
		rootGroup.setAttribute('class', 'cr-ht-fan-root');
		const rootCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		rootCircle.setAttribute('cx', String(cx));
		rootCircle.setAttribute('cy', String(cy));
		rootCircle.setAttribute('r', String(innerR - 6));
		rootCircle.setAttribute('class', 'cr-ht-fan-root-circle' + (root ? ' ' + sexClass(root.sex) : ''));
		if (root) rootCircle.setAttribute('data-cr-id', root.crId);
		rootGroup.appendChild(rootCircle);

		if (root?.avatarUrl) {
			const clipId = `cr-ht-root-clip-${root.crId}`;
			const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
			const clip = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
			clip.setAttribute('id', clipId);
			const clipCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
			clipCircle.setAttribute('cx', String(cx));
		clipCircle.setAttribute('cy', String(cy - 22));
			clipCircle.setAttribute('r', '30');
			clip.appendChild(clipCircle);
			defs.appendChild(clip);
			svg.appendChild(defs);

			const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
			img.setAttribute('href', root.avatarUrl);
			img.setAttribute('x', String(cx - 30));
			img.setAttribute('y', String(cy - 52));
			img.setAttribute('width', '60');
			img.setAttribute('height', '60');
			img.setAttribute('preserveAspectRatio', 'xMidYMin slice');
			img.setAttribute('clip-path', `url(#${clipId})`);
			rootGroup.appendChild(img);
		} else if (root) {
			const silhouette = document.createElementNS('http://www.w3.org/2000/svg', 'image');
			silhouette.setAttribute('href', silhouetteDataUri(root.sex, document.body.classList.contains('theme-dark')));
			silhouette.setAttribute('x', String(cx - 22));
			silhouette.setAttribute('y', String(cy - 44));
			silhouette.setAttribute('width', '44');
			silhouette.setAttribute('height', '44');
			silhouette.setAttribute('class', 'cr-ht-fan-silhouette');
			rootGroup.appendChild(silhouette);
		}

		if (root) {
			const name = document.createElementNS('http://www.w3.org/2000/svg', 'text');
			name.setAttribute('x', String(cx));
			name.setAttribute('y', String(cy + 26));
			name.setAttribute('text-anchor', 'middle');
			name.setAttribute('class', 'cr-ht-fan-root-name');
			const rootParts = splitPersonName(root.name);
			const rootLine1 = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
			rootLine1.setAttribute('x', String(cx));
			rootLine1.textContent = rootParts.given || root.name;
			name.appendChild(rootLine1);
			if (rootParts.surnames) {
				const rootLine2 = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
				rootLine2.setAttribute('x', String(cx));
				rootLine2.setAttribute('dy', '1.15em');
				rootLine2.setAttribute('class', 'cr-ht-fan-root-surname');
				rootLine2.textContent = rootParts.surnames;
				name.appendChild(rootLine2);
			}
			const rootTitle = document.createElementNS('http://www.w3.org/2000/svg', 'title');
			const rootLife = formatLifeLabel(root);
			rootTitle.textContent = rootLife ? root.name + ' (' + rootLife + ')' : root.name;
			rootGroup.appendChild(rootTitle);
			rootGroup.appendChild(name);

			const life = formatLifeLabel(root);
			if (life) {
				const dates = document.createElementNS('http://www.w3.org/2000/svg', 'text');
				dates.setAttribute('x', String(cx));
				dates.setAttribute('y', String(cy + (splitPersonName(root.name).surnames ? 62 : 46)));
				dates.setAttribute('text-anchor', 'middle');
				dates.setAttribute('class', 'cr-ht-fan-root-dates');
				dates.textContent = life;
				rootGroup.appendChild(dates);

				const radius = innerR - 10;
				const available = (dy: number): number =>
					2 * Math.sqrt(Math.max(0, radius * radius - dy * dy));
				const measure = (value: string): number => {
					dates.textContent = value;
					try {
						const len = dates.getComputedTextLength();
						if (len > 0) return len;
					} catch {
						// Not rendered yet.
					}
					return value.length * 6.2;
				};
				const hasSurname = Boolean(splitPersonName(root.name).surnames);
				const firstY = hasSurname ? 62 : 46;
				if (measure(life) > available(firstY)) {
					let lines = life.split(' · ');
					if (!root.isLiving && lines.length === 2 && measure(lines[0]) > available(43)) {
						const endpoints = lines[0].split(' – ');
						if (endpoints.length === 2) {
							lines = [endpoints[0] + ' –', endpoints[1], lines[1]];
						}
					}
					let positions: number[];
					if (lines.length === 1) {
						positions = [firstY];
					} else if (lines.length === 2) {
						if (hasSurname) name.setAttribute('y', String(cy + 21));
						positions = [47, 60];
					} else {
						name.setAttribute('y', String(cy + (hasSurname ? 14 : 22)));
						for (const child of Array.from(rootGroup.children)) {
							if (child.tagName.toLowerCase() === 'image') {
								child.setAttribute('x', String(cx - 23));
								child.setAttribute('y', String(cy - 64));
								child.setAttribute('width', '46');
								child.setAttribute('height', '46');
								const clipRef = child.getAttribute('clip-path') ?? '';
								const id = clipRef.startsWith('url(#') ? clipRef.slice(5, -1) : '';
								const clip = Array.from(svg.querySelectorAll('clipPath')).find(c => c.id === id);
								const clipCircle = clip?.querySelector('circle');
								clipCircle?.setAttribute('cy', String(cy - 41));
								clipCircle?.setAttribute('r', '23');
							} else if (child.classList.contains('cr-ht-fan-root-initials')) {
								child.setAttribute('y', String(cy - 28));
							}
						}
						positions = hasSurname ? [43, 55, 66] : [39, 52, 65];
					}
					const widths = lines.map(line => measure(line));
					dates.textContent = '';
					dates.setAttribute('y', String(cy + positions[0]));
					lines.forEach((line, i) => {
						const span = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
						span.setAttribute('x', String(cx));
						span.setAttribute('y', String(cy + positions[i]));
						span.textContent = line;
						const max = available(positions[i]);
						if (widths[i] > max) {
							span.setAttribute('textLength', String(Math.max(1, max)));
							span.setAttribute('lengthAdjust', 'spacingAndGlyphs');
						}
						dates.appendChild(span);
					});
				}
			}

			rootGroup.addEventListener('click', (e) => this.handleCardActivate(root.crId, e));
		}
		svg.appendChild(rootGroup);

		const fanClipPrefix = 'cr-ht-fan-' + (++HeritageTreeRenderer.fanSequence);
		for (let gen = 1; gen <= maxGen; gen++) {
			const start = 2 ** gen;
			const end = 2 ** (gen + 1) - 1;
			const count = end - start + 1;
			const r0 = innerR + (gen - 1) * ringWidth;
			const r1 = innerR + gen * ringWidth;

			for (let i = 0; i < count; i++) {
				const sosa = start + i;
				const a0 = Math.PI - (i / count) * Math.PI;
				const a1 = Math.PI - ((i + 1) / count) * Math.PI;
				const person = bySosa.get(sosa);
				const branch = person?.branch ?? model.placeholders.find(p => p.sosa === sosa)?.branch ?? 'root';

				const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
				if (person) path.setAttribute('data-cr-id', person.crId);
				path.setAttribute('d', this.describeArc(cx, cy, r0, r1, a0, a1));
				path.setAttribute('class', 'cr-ht-fan-segment branch-' + branch);
				if (person) {
					path.addEventListener('click', (e) => this.handleCardActivate(person.crId, e));
				}
				svg.appendChild(path);

				const midA = (a0 + a1) / 2;
				const midR = (r0 + r1) / 2;
				const tx = cx + Math.cos(midA) * midR;
				const ty = cy - Math.sin(midA) * midR;
				const angleDeg = (-midA * 180) / Math.PI + 90;
				const available = Math.min(
					2 * r0 * Math.sin(Math.min((a0 - a1) / 2, Math.PI / 2)),
					180
				) - 10;
				const NS = 'http://www.w3.org/2000/svg';

				if (!person) {
					if (available >= 22) {
						const label = document.createElementNS(NS, 'text');
						label.setAttribute('x', String(tx));
						label.setAttribute('y', String(ty));
						label.setAttribute('text-anchor', 'middle');
						label.setAttribute('dominant-baseline', 'middle');
						label.setAttribute('class', 'cr-ht-fan-label is-placeholder');
						label.setAttribute('transform', 'rotate(' + angleDeg + ', ' + tx + ', ' + ty + ')');
						label.textContent = '+';
						svg.appendChild(label);
					}
					continue;
				}

				const life = formatLifeLabel(person);
				const titleText = person.name + (life ? ' (' + life + ')' : '');
				const title = document.createElementNS(NS, 'title');
				title.textContent = titleText;
				path.appendChild(title);

				// Very narrow outer sectors keep their full information in the tooltip.
				if (available < 28) continue;

				const group = document.createElementNS(NS, 'g');
				group.setAttribute('class', 'cr-ht-fan-person');
				group.setAttribute('transform', 'rotate(' + angleDeg + ', ' + tx + ', ' + ty + ')');
				svg.appendChild(group);

				const { given, surnames } = splitPersonName(person.name);
				let nameLines = surnames ? [given || person.name, surnames] : [given || person.name];
				const description = available >= 58 ? formatFanLifeLabel(person) : '';
				if (available < 42) nameLines = [given || person.name];

				const fontSize = available < 58 ? 9 : available < 85 ? 11 : 12;
				const nameStep = fontSize + 2;
				const descSize = fontSize - 2;
				let avatarSize = 0;
				if (available >= 48) {
					avatarSize = Math.min(40, available * 0.42);
					const reserved = nameLines.length * nameStep + (description ? descSize + 3 : 0) + 8;
					avatarSize = Math.min(avatarSize, ringWidth - 12 - reserved);
					if (avatarSize < 16) avatarSize = 0;
				}
				const avatarBlock = avatarSize > 0 ? avatarSize + 4 : 0;
				const total = avatarBlock + nameLines.length * nameStep + (description ? descSize + 3 : 0);
				let y = ty - total / 2;

				if (avatarSize > 0) {
					const ay = y + avatarSize / 2;
					const initial = document.createElementNS(NS, 'circle');
					initial.setAttribute('cx', String(tx));
					initial.setAttribute('cy', String(ay));
					initial.setAttribute('r', String(avatarSize / 2));
					initial.setAttribute('class', 'cr-ht-fan-avatar-bg');
					group.appendChild(initial);

					initial.setAttribute('class', 'cr-ht-fan-avatar-bg ' + sexClass(person.sex));
					const initials = document.createElementNS(NS, 'image');
					initials.setAttribute('href', silhouetteDataUri(person.sex, document.body.classList.contains('theme-dark')));
					initials.setAttribute('x', String(tx - avatarSize * 0.38));
					initials.setAttribute('y', String(ay - avatarSize * 0.38));
					initials.setAttribute('width', String(avatarSize * 0.76));
					initials.setAttribute('height', String(avatarSize * 0.76));
					initials.setAttribute('class', 'cr-ht-fan-silhouette');
					group.appendChild(initials);

					if (person.avatarUrl) {
						const clipId = fanClipPrefix + '-' + sosa;
						const defs = document.createElementNS(NS, 'defs');
						const clip = document.createElementNS(NS, 'clipPath');
						clip.setAttribute('id', clipId);
						const circle = document.createElementNS(NS, 'circle');
						circle.setAttribute('cx', String(tx));
						circle.setAttribute('cy', String(ay));
						circle.setAttribute('r', String(avatarSize / 2));
						clip.appendChild(circle);
						defs.appendChild(clip);
						group.appendChild(defs);

						const img = document.createElementNS(NS, 'image');
						img.setAttribute('href', person.avatarUrl);
						img.setAttribute('x', String(tx - avatarSize / 2));
						img.setAttribute('y', String(ay - avatarSize / 2));
						img.setAttribute('width', String(avatarSize));
						img.setAttribute('height', String(avatarSize));
						img.setAttribute('preserveAspectRatio', 'xMidYMid slice');
						img.setAttribute('clip-path', 'url(#' + clipId + ')');
						img.addEventListener('load', () => { initials.setAttribute('display', 'none'); });
						img.addEventListener('error', () => {
							img.remove();
							initials.removeAttribute('display');
						});
						group.appendChild(img);
					}
					y += avatarBlock;
				}

				const label = document.createElementNS(NS, 'text');
				label.setAttribute('x', String(tx));
				label.setAttribute('text-anchor', 'middle');
				label.setAttribute('dominant-baseline', 'central');
				label.setAttribute('class', 'cr-ht-fan-label');
				label.setAttribute('font-size', String(fontSize));
				label.setAttribute('class', 'cr-ht-fan-label is-sized');
				group.appendChild(label);

				const addLine = (value: string, cls: string, size: number, step: number) => {
					const span = document.createElementNS(NS, 'tspan');
					span.setAttribute('x', String(tx));
					span.setAttribute('y', String(y + step / 2));
					span.setAttribute('class', cls);
					span.setAttribute('font-size', String(size));
					label.appendChild(span);
					const fitted = fitText(value, available, text => {
						span.textContent = text;
						try {
							const len = span.getComputedTextLength();
							if (len > 0) return len;
						} catch {
							// Not rendered yet.
						}
						return text.length * size * 0.55;
					});
					span.textContent = fitted;
					y += step;
				};
				nameLines.forEach((line, index) => {
					addLine(line, index === 0 ? 'cr-ht-fan-label-given' : 'cr-ht-fan-label-surname', fontSize, nameStep);
				});
				if (description) {
					y += 1;
					addLine(description, 'cr-ht-fan-label-description', descSize, descSize + 2);
				}
			}
		}
	}

	private describeArc(
		cx: number,
		cy: number,
		r0: number,
		r1: number,
		a0: number,
		a1: number
	): string {
		const p = (r: number, a: number) => [
			cx + Math.cos(a) * r,
			cy - Math.sin(a) * r,
		] as const;
		const [x0, y0] = p(r0, a0);
		const [x1, y1] = p(r1, a0);
		const [x2, y2] = p(r1, a1);
		const [x3, y3] = p(r0, a1);
		const large = 0;
		return [
			`M ${x0} ${y0}`,
			`L ${x1} ${y1}`,
			`A ${r1} ${r1} 0 ${large} 1 ${x2} ${y2}`,
			`L ${x3} ${y3}`,
			`A ${r0} ${r0} 0 ${large} 0 ${x0} ${y0}`,
			'Z',
		].join(' ');
	}
}

interface FamilyUnit {
	id: string;
	el: HTMLElement;
	generation: number;
	members: HeritagePersonCard[];
	order: number;
	initialMembers?: HeritagePersonCard[];
}

function unionStatus(a: HeritagePersonCard, b: HeritagePersonCard): string {
	const fromA = a.unions?.find(item => item.spouseCrId === b.crId)?.status;
	const fromB = b.unions?.find(item => item.spouseCrId === a.crId)?.status;
	return fromA || fromB || '';
}
