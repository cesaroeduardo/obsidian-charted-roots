import { TFile, type App } from 'obsidian';
import type { PersonNode } from '../../../core/family-graph';
import { resolvePersonAvatarFile } from './heritage-avatar';

export function heritageSearchAvatar(app: App, person: PersonNode | undefined): string | null {
	if (!person?.file) return null;
	const fm = app.metadataCache.getFileCache(person.file)?.frontmatter as Record<string, unknown> | undefined;
	const file = resolvePersonAvatarFile({
		frontmatter: fm,
		mediaFallback: person.media,
		sourcePath: person.file.path,
		lookup: {
			getByPath: path => {
				const found = app.vault.getAbstractFileByPath(path);
				return found instanceof TFile ? found : null;
			},
			getFirstLinkpathDest: (path, source) => app.metadataCache.getFirstLinkpathDest(path, source),
		},
	});
	return file instanceof TFile ? app.vault.getResourcePath(file) : null;
}

export function heritageSearchPerson(app: App, person: PersonNode) {
	const fm = person.file
		? app.metadataCache.getFileCache(person.file)?.frontmatter as Record<string, unknown> | undefined
		: undefined;
	const names: string[] = [];
	for (const value of [person.nickname, fm?.apelido, fm?.nickname, fm?.aliases]) {
		for (const item of Array.isArray(value) ? value : [value]) {
			if (typeof item === 'string' || typeof item === 'number') {
				const text = String(item).trim();
				if (text && !names.includes(text)) names.push(text);
			}
		}
	}
	return {
		crId: person.crId,
		name: person.name,
		birthDate: person.birthDate,
		deathDate: person.deathDate,
		cr_living: person.cr_living,
		sex: person.sex ?? null,
		nickname: names.join(' '),
	};
}
