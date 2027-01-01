import { MarkdownRenderChild, type MarkdownPostProcessorContext } from 'obsidian';
import type CanvasRootsPlugin from '../../../main';

export class ActionsProcessor {
	constructor(private readonly plugin: CanvasRootsPlugin) {}

	process(_source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext): void {
		el.empty();
		el.addClass('cr-actions-block');
		const child = new MarkdownRenderChild(el);
		ctx.addChild(child);

		const row = el.createDiv({ cls: 'cr-actions-row' });
		const tree = row.createEl('button', {
			cls: 'cr-actions-btn',
			attr: { type: 'button' },
		});
		tree.createSpan({ cls: 'cr-actions-label', text: 'Abrir árvore genealógica' });
		tree.addEventListener('click', () => {
			void this.plugin.activateFamilyChartView();
		});

		const calendar = row.createEl('button', {
			cls: 'cr-actions-btn',
			attr: { type: 'button' },
		});
		calendar.createSpan({ cls: 'cr-actions-label', text: 'Abrir calendário de aniversários' });
		calendar.addEventListener('click', () => {
			void this.plugin.activateBirthdayCalendarView();
		});
	}
}
