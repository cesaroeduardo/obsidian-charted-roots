/**
 * MyHeritage-inspired heritage tree renderer (family / pedigree / fan).
 * Portuguese (pt-BR) chrome labels match the reference screenshots.
 */

import { setIcon } from 'obsidian';
import type { HeritagePersonCard, HeritagePlaceholder, HeritageTreeModel, HeritageTreeViewMode } from './types';
import { formatLifeLabel } from './heritage-tree-model';

export interface HeritageTreeRendererCallbacks {
	onSelectPerson?: (crId: string) => void;
	onChangeView?: (view: HeritageTreeViewMode) => void;
	onChangeGenerations?: (generations: number) => void;
	onSearch?: () => void;
	onHome?: () => void;
}

export class HeritageTreeRenderer {
	private host: HTMLElement;
	private model: HeritageTreeModel | null = null;
	private callbacks: HeritageTreeRendererCallbacks;
	private stageEl: HTMLElement | null = null;
	private viewportEl: HTMLElement | null = null;
	private scale = 1;
	private panX = 0;
	private panY = 0;
	private dragging = false;
	private dragStartX = 0;
	private dragStartY = 0;
	private panStartX = 0;
	private panStartY = 0;

	constructor(host: HTMLElement, callbacks: HeritageTreeRendererCallbacks = {}) {
		this.host = host;
		this.callbacks = callbacks;
	}

	render(model: HeritageTreeModel): void {
		this.model = model;
		this.host.empty();
		this.host.addClass('cr-heritage-tree');

		this.buildChrome(model);
		this.viewportEl = this.host.createDiv({ cls: 'cr-heritage-viewport' });
		this.stageEl = this.viewportEl.createDiv({ cls: 'cr-heritage-stage' });
		this.bindPanZoom(this.viewportEl);

		switch (model.view) {
			case 'pedigree':
				this.renderPedigree(model, this.stageEl);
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
		// Fit after layout so content is visible on first open
		requestAnimationFrame(() => this.fitToView());
	}

	setCallbacks(callbacks: HeritageTreeRendererCallbacks): void {
		this.callbacks = { ...this.callbacks, ...callbacks };
	}

	destroy(): void {
		this.host.empty();
		this.stageEl = null;
		this.viewportEl = null;
		this.model = null;
	}

	zoomIn(): void {
		this.scale = Math.min(2.5, this.scale * 1.15);
		this.applyTransform();
	}

	zoomOut(): void {
		this.scale = Math.max(0.35, this.scale / 1.15);
		this.applyTransform();
	}

	fitToView(): void {
		if (!this.viewportEl || !this.stageEl) return;
		const vb = this.viewportEl.getBoundingClientRect();
		const content = this.stageEl.firstElementChild as HTMLElement | null;
		if (!content) return;
		const cb = content.getBoundingClientRect();
		// Content is already scaled; measure unscaled size
		const unscaledW = cb.width / this.scale || content.scrollWidth;
		const unscaledH = cb.height / this.scale || content.scrollHeight;
		if (unscaledW < 1 || unscaledH < 1) return;

		const pad = 48;
		const scaleX = (vb.width - pad) / unscaledW;
		const scaleY = (vb.height - pad) / unscaledH;
		this.scale = Math.max(0.35, Math.min(1.2, Math.min(scaleX, scaleY)));
		this.panX = (vb.width - unscaledW * this.scale) / 2;
		this.panY = (vb.height - unscaledH * this.scale) / 2;
		this.applyTransform();
	}

	goHome(): void {
		this.scale = 1;
		this.panX = 0;
		this.panY = 0;
		this.applyTransform();
		this.fitToView();
		this.callbacks.onHome?.();
	}

	private applyTransform(): void {
		if (!this.stageEl) return;
		this.stageEl.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.scale})`;
	}

	private bindPanZoom(viewport: HTMLElement): void {
		viewport.addEventListener('wheel', (e) => {
			e.preventDefault();
			const delta = e.deltaY > 0 ? 1 / 1.08 : 1.08;
			this.scale = Math.max(0.35, Math.min(2.5, this.scale * delta));
			this.applyTransform();
		}, { passive: false });

		viewport.addEventListener('pointerdown', (e) => {
			if ((e.target as HTMLElement).closest('.cr-ht-card, .cr-ht-placeholder, button, select, input')) {
				return;
			}
			this.dragging = true;
			this.dragStartX = e.clientX;
			this.dragStartY = e.clientY;
			this.panStartX = this.panX;
			this.panStartY = this.panY;
			viewport.setPointerCapture(e.pointerId);
		});

		viewport.addEventListener('pointermove', (e) => {
			if (!this.dragging) return;
			this.panX = this.panStartX + (e.clientX - this.dragStartX);
			this.panY = this.panStartY + (e.clientY - this.dragStartY);
			this.applyTransform();
		});

		viewport.addEventListener('pointerup', () => {
			this.dragging = false;
		});
	}

	private buildChrome(model: HeritageTreeModel): void {
		const chrome = this.host.createDiv({ cls: 'cr-heritage-chrome' });

		const left = chrome.createDiv({ cls: 'cr-heritage-chrome-left' });
		left.createSpan({
			cls: 'cr-heritage-counter',
			text: `${model.visibleCount} de ${model.totalPeople} pessoas`,
		});

		const switcher = left.createDiv({ cls: 'cr-heritage-switcher' });
		const modes: Array<{ id: HeritageTreeViewMode; label: string }> = [
			{ id: 'family', label: 'Família' },
			{ id: 'pedigree', label: 'Pedigree' },
			{ id: 'fan', label: 'Leque' },
		];
		for (const mode of modes) {
			const btn = switcher.createEl('button', {
				cls: `cr-heritage-switcher-btn${model.view === mode.id ? ' is-active' : ''}`,
				text: mode.label,
			});
			btn.addEventListener('click', () => this.callbacks.onChangeView?.(mode.id));
		}

		const right = chrome.createDiv({ cls: 'cr-heritage-chrome-right' });

		const genWrap = right.createDiv({ cls: 'cr-heritage-generations' });
		genWrap.createSpan({ text: 'Gerações:' });
		const select = genWrap.createEl('select', { cls: 'cr-heritage-generations-select' });
		const options = [3, 4, 5, 6, 7, 8];
		for (const n of options) {
			const opt = select.createEl('option', {
				text: n >= 5 && model.view === 'family' && n === 5 ? '5+' : String(n),
				value: String(n),
			});
			if (n === model.generations) opt.selected = true;
		}
		select.addEventListener('change', () => {
			const value = Number(select.value) || 5;
			this.callbacks.onChangeGenerations?.(value);
		});

		const searchBtn = right.createEl('button', {
			cls: 'cr-heritage-tool-btn',
			attr: { 'aria-label': 'Procurar uma pessoa' },
		});
		setIcon(searchBtn, 'search');
		searchBtn.addEventListener('click', () => this.callbacks.onSearch?.());

		const tools = this.host.createDiv({ cls: 'cr-heritage-fab' });
		const fitBtn = tools.createEl('button', { cls: 'cr-heritage-tool-btn', attr: { 'aria-label': 'Ajustar à tela' } });
		setIcon(fitBtn, 'maximize');
		fitBtn.addEventListener('click', () => this.fitToView());

		const homeBtn = tools.createEl('button', { cls: 'cr-heritage-tool-btn', attr: { 'aria-label': 'Centralizar na pessoa raiz' } });
		setIcon(homeBtn, 'home');
		homeBtn.addEventListener('click', () => this.goHome());

		const zoomInBtn = tools.createEl('button', { cls: 'cr-heritage-tool-btn', attr: { 'aria-label': 'Aumentar zoom' } });
		setIcon(zoomInBtn, 'plus');
		zoomInBtn.addEventListener('click', () => this.zoomIn());

		const zoomOutBtn = tools.createEl('button', { cls: 'cr-heritage-tool-btn', attr: { 'aria-label': 'Diminuir zoom' } });
		setIcon(zoomOutBtn, 'minus');
		zoomOutBtn.addEventListener('click', () => this.zoomOut());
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

		const avatar = el.createDiv({ cls: 'cr-ht-avatar' });
		if (card.avatarUrl) {
			avatar.createEl('img', { attr: { src: card.avatarUrl, alt: card.name } });
		} else {
			avatar.createDiv({ cls: 'cr-ht-avatar-placeholder' });
		}
		if (card.isLiving) {
			avatar.createDiv({ cls: 'cr-ht-living-dot', attr: { title: 'Vivo(a)' } });
		}

		const text = el.createDiv({ cls: 'cr-ht-card-text' });
		text.createDiv({ cls: 'cr-ht-card-name', text: opts?.compact ? card.firstName : card.name });
		if (showDates) {
			const life = formatLifeLabel(card);
			if (life) text.createDiv({ cls: 'cr-ht-card-dates', text: life });
		}

		el.addEventListener('click', () => this.callbacks.onSelectPerson?.(card.crId));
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

	/** Family view: root at bottom, ancestors stacked upward, couples side by side. */
	private renderFamily(model: HeritageTreeModel, stage: HTMLElement): void {
		const root = stage.createDiv({ cls: 'cr-ht-family' });
		const byGen = new Map<number, HeritagePersonCard[]>();
		for (const person of model.people) {
			const list = byGen.get(person.generation) ?? [];
			list.push(person);
			byGen.set(person.generation, list);
		}

		const maxGen = Math.max(...byGen.keys(), 0);
		// Render top-down visually but generation 0 (root) at bottom
		for (let gen = maxGen; gen >= 0; gen--) {
			const row = root.createDiv({ cls: 'cr-ht-family-row', attr: { 'data-generation': String(gen) } });
			const people = (byGen.get(gen) ?? []).sort((a, b) => a.sosa - b.sosa);

			// Pair spouses where possible
			const rendered = new Set<string>();
			for (const person of people) {
				if (rendered.has(person.crId)) continue;
				const couple = row.createDiv({ cls: 'cr-ht-couple' });

				const spouse = people.find(p =>
					!rendered.has(p.crId) &&
					p.crId !== person.crId &&
					(person.spouseCrIds.includes(p.crId) || p.spouseCrIds.includes(person.crId))
				);

				if (spouse) {
					// Father/male-ish on left when known
					const left = person.sex === 'F' && spouse.sex !== 'F' ? spouse : person;
					const right = left === person ? spouse : person;
					this.createPersonCard(couple, left, { compact: true });
					couple.createDiv({ cls: 'cr-ht-couple-link' });
					this.createPersonCard(couple, right, { compact: true });
					rendered.add(left.crId);
					rendered.add(right.crId);
				} else {
					this.createPersonCard(couple, person, { compact: true });
					rendered.add(person.crId);

					// Missing parent placeholders for this generation's people
					if (gen < model.generations) {
						const missingFather = !person.fatherCrId ||
							!model.people.some(p => p.crId === person.fatherCrId);
						const missingMother = !person.motherCrId ||
							!model.people.some(p => p.crId === person.motherCrId);
						// Only show placeholders on the top-most visible generation row above root
						if (gen === maxGen && (missingFather || missingMother)) {
							const phRow = couple.createDiv({ cls: 'cr-ht-inline-placeholders' });
							if (missingFather) {
								this.createPlaceholder(phRow, {
									kind: 'father',
									childCrId: person.crId,
									generation: gen + 1,
									sosa: person.sosa * 2,
									branch: person.branch,
								});
							}
							if (missingMother) {
								this.createPlaceholder(phRow, {
									kind: 'mother',
									childCrId: person.crId,
									generation: gen + 1,
									sosa: person.sosa * 2 + 1,
									branch: person.branch,
								});
							}
						}
					}
				}
			}
		}
	}

	/** Pedigree: root left, ancestors branching right. */
	private renderPedigree(model: HeritageTreeModel, stage: HTMLElement): void {
		const wrap = stage.createDiv({ cls: 'cr-ht-pedigree' });
		const bySosa = new Map(model.people.map(p => [p.sosa, p]));
		const maxGen = model.generations;

		const columns = wrap.createDiv({ cls: 'cr-ht-pedigree-columns' });
		for (let gen = 0; gen <= maxGen; gen++) {
			const col = columns.createDiv({ cls: 'cr-ht-pedigree-col', attr: { 'data-generation': String(gen) } });
			const start = 2 ** gen;
			const end = 2 ** (gen + 1) - 1;
			for (let sosa = start; sosa <= end; sosa++) {
				const slot = col.createDiv({ cls: 'cr-ht-pedigree-slot' });
				const person = bySosa.get(sosa);
				if (person) {
					this.createPersonCard(slot, person, { showDates: true });
				} else {
					const ph = model.placeholders.find(p => p.sosa === sosa);
					if (ph) this.createPlaceholder(slot, ph);
					else slot.createDiv({ cls: 'cr-ht-pedigree-empty' });
				}
			}
		}
	}

	/** Fan chart: semicircle with root at center-bottom. */
	private renderFan(model: HeritageTreeModel, stage: HTMLElement): void {
		const wrap = stage.createDiv({ cls: 'cr-ht-fan' });
		const size = 720;
		const cx = size / 2;
		const cy = size * 0.92;
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
		svg.setAttribute('class', 'cr-ht-fan-svg');
		svg.setAttribute('width', String(size));
		svg.setAttribute('height', String(size));
		wrap.appendChild(svg);

		const bySosa = new Map(model.people.map(p => [p.sosa, p]));
		const maxGen = model.generations;
		const ringWidth = (size * 0.42) / Math.max(maxGen, 1);
		const innerR = 54;

		// Root circle in the center
		const root = bySosa.get(1);
		const rootGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
		rootGroup.setAttribute('class', 'cr-ht-fan-root');
		const rootCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		rootCircle.setAttribute('cx', String(cx));
		rootCircle.setAttribute('cy', String(cy - 8));
		rootCircle.setAttribute('r', String(innerR - 6));
		rootCircle.setAttribute('class', 'cr-ht-fan-root-circle');
		rootGroup.appendChild(rootCircle);

		if (root?.avatarUrl) {
			const clipId = 'cr-ht-root-clip';
			const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
			const clip = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
			clip.setAttribute('id', clipId);
			const clipCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
			clipCircle.setAttribute('cx', String(cx));
			clipCircle.setAttribute('cy', String(cy - 8));
			clipCircle.setAttribute('r', '28');
			clip.appendChild(clipCircle);
			defs.appendChild(clip);
			svg.appendChild(defs);

			const img = document.createElementNS('http://www.w3.org/2000/svg', 'image');
			img.setAttribute('href', root.avatarUrl);
			img.setAttribute('x', String(cx - 28));
			img.setAttribute('y', String(cy - 36));
			img.setAttribute('width', '56');
			img.setAttribute('height', '56');
			img.setAttribute('clip-path', `url(#${clipId})`);
			rootGroup.appendChild(img);
		}

		if (root) {
			const name = document.createElementNS('http://www.w3.org/2000/svg', 'text');
			name.setAttribute('x', String(cx));
			name.setAttribute('y', String(cy + 36));
			name.setAttribute('text-anchor', 'middle');
			name.setAttribute('class', 'cr-ht-fan-root-name');
			name.textContent = root.name;
			rootGroup.appendChild(name);

			const life = formatLifeLabel(root);
			if (life) {
				const dates = document.createElementNS('http://www.w3.org/2000/svg', 'text');
				dates.setAttribute('x', String(cx));
				dates.setAttribute('y', String(cy + 52));
				dates.setAttribute('text-anchor', 'middle');
				dates.setAttribute('class', 'cr-ht-fan-root-dates');
				dates.textContent = life;
				rootGroup.appendChild(dates);
			}

			rootGroup.addEventListener('click', () => this.callbacks.onSelectPerson?.(root.crId));
		}
		svg.appendChild(rootGroup);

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
				path.setAttribute('d', this.describeArc(cx, cy, r0, r1, a0, a1));
				path.setAttribute('class', `cr-ht-fan-segment branch-${branch}`);
				if (person) {
					path.addEventListener('click', () => this.callbacks.onSelectPerson?.(person.crId));
				}
				svg.appendChild(path);

				const midA = (a0 + a1) / 2;
				const midR = (r0 + r1) / 2;
				const tx = cx + Math.cos(midA) * midR;
				const ty = cy - Math.sin(midA) * midR;
				const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
				label.setAttribute('x', String(tx));
				label.setAttribute('y', String(ty));
				label.setAttribute('text-anchor', 'middle');
				label.setAttribute('dominant-baseline', 'middle');
				label.setAttribute('class', 'cr-ht-fan-label');
				const angleDeg = (-midA * 180) / Math.PI + 90;
				label.setAttribute('transform', `rotate(${angleDeg}, ${tx}, ${ty})`);

				if (person) {
					label.textContent = person.firstName;
					const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
					title.textContent = `${person.name}${formatLifeLabel(person) ? ` (${formatLifeLabel(person)})` : ''}`;
					path.appendChild(title);
				} else {
					label.textContent = '+';
					label.setAttribute('class', 'cr-ht-fan-label is-placeholder');
				}
				svg.appendChild(label);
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
