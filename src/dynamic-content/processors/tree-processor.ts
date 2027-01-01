/**
 * Heritage tree processor
 *
 * Handles the `charted-roots-tree` code block so a note can embed the
 * MyHeritage-style family / pedigree / fan views.
 *
 * ```charted-roots-tree
 * root: ernesto-de-cordova
 * view: family
 * generations: 5
 * ```
 */

import { MarkdownPostProcessorContext, MarkdownRenderChild } from 'obsidian';
import type CanvasRootsPlugin from '../../../main';
import { DynamicContentService, renderBlockError } from '../services/dynamic-content-service';
import { resolveChartRootCrId } from '../../core/chart-root-resolver';
import {
	buildHeritageTreeModel,
	HeritageTreeRenderer,
	type HeritageTreeViewMode,
} from '../../ui/views/heritage-tree';

function parseView(value: unknown): HeritageTreeViewMode {
	if (value === 'pedigree' || value === 'fan' || value === 'family') return value;
	return 'family';
}

export class TreeProcessor {
	private plugin: CanvasRootsPlugin;
	private service: DynamicContentService;

	constructor(plugin: CanvasRootsPlugin) {
		this.plugin = plugin;
		this.service = new DynamicContentService(plugin);
	}

	process(
		source: string,
		el: HTMLElement,
		ctx: MarkdownPostProcessorContext
	): void {
		try {
			const config = this.service.parseConfig(source);
			const context = this.service.buildContext(ctx);
			const familyGraph = this.plugin.createFamilyGraphService();

			const preferred =
				(typeof config.root === 'string' && config.root) ||
				(typeof config.cr_id === 'string' && config.cr_id) ||
				context?.crId ||
				null;

			const rootCrId = resolveChartRootCrId({
				app: this.plugin.app,
				settings: this.plugin.settings,
				familyGraph,
				preferredCrId: preferred,
			});

			if (!rootCrId) {
				renderBlockError(el, 'Nenhuma pessoa encontrada para a árvore genealógica.');
				return;
			}

			const view = parseView(config.view);
			const generations = Number(config.generations) ||
				this.plugin.settings.defaultHeritageGenerations ||
				5;

			const component = new MarkdownRenderChild(el);
			ctx.addChild(component);

			const mediaService = this.plugin.getMediaService();
			const model = buildHeritageTreeModel({
				familyGraph,
				rootCrId,
				view,
				generations,
				resolveAvatarUrl: (person) => {
					if (!mediaService || !person.media?.length) return null;
					const file = mediaService.getFirstThumbnailFile(person.media);
					return file ? this.plugin.app.vault.getResourcePath(file) : null;
				},
			});

			if (!model) {
				renderBlockError(el, 'Não foi possível montar a árvore para esta pessoa.');
				return;
			}

			el.empty();
			el.addClass('cr-heritage-embed');
			const host = el.createDiv({ cls: 'cr-heritage-tree is-embedded' });

			const renderer = new HeritageTreeRenderer(host, {
				onSelectPerson: (crId) => {
					void this.plugin.activateFamilyChartView(crId, true, false, { heritageView: view, generations });
				},
				onChangeView: (nextView) => {
					void this.plugin.activateFamilyChartView(rootCrId, true, false, {
						heritageView: nextView,
						generations,
					});
				},
				onChangeGenerations: (nextGenerations) => {
					void this.plugin.activateFamilyChartView(rootCrId, true, false, {
						heritageView: view,
						generations: nextGenerations,
					});
				},
				onSearch: () => {
					void this.plugin.activateFamilyChartView(rootCrId, true, false, {
						heritageView: view,
						generations,
					});
				},
			}, { spacing: this.plugin.settings.heritageTreeSpacing });
			renderer.render(model);

			component.register(() => renderer.destroy());
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			renderBlockError(el, `Erro ao renderizar a árvore: ${message}`);
		}
	}
}
