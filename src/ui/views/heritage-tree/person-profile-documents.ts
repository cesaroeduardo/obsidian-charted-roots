import { TFile, type App } from 'obsidian';

export interface ProfileDocument {
	path: string;
	title: string;
	kind: 'pdf' | 'image' | 'note' | 'file';
	thumbnailUrl: string | null;
}

const IMAGES = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'avif', 'heic']);
const DOCUMENT_FIELDS = new Set([
	'documentos', 'documento', 'documents', 'document', 'sources', 'source',
	'fontes', 'fonte', 'media', 'midia', 'mídia', 'anexos', 'anexo', 'attachments', 'attachment',
]);

function links(text: string): string[] {
	const B = String.fromCharCode(96);
	const clean = text
		.replace(new RegExp(B + '{3}[\\s\\S]*?' + B + '{3}|~~~[\\s\\S]*?~~~', 'g'), '')
		.replace(new RegExp(B + '[^' + B + '\\n]*' + B, 'g'), '');
	const result: string[] = [];
	for (const m of clean.matchAll(/!?\[\[([^\]\n]+)\]\]/g)) {
		const link = m[1].split('|')[0].replace(/\\$/, '').split('#')[0].trim();
		if (link) result.push(link);
	}
	for (const m of clean.matchAll(/!?\[[^\]\n]*\]\((<[^>\n]+>|[^\n]+?)\)/g)) {
		let link = m[1].trim();
		if (link.startsWith('<') && link.endsWith('>')) link = link.slice(1, -1);
		if (!link || /^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(link)) continue;
		link = link.split('#')[0];
		try { link = decodeURIComponent(link); } catch { /* Keep literal path. */ }
		if (link) result.push(link);
	}
	return result;
}

function frontmatterStrings(value: unknown): string[] {
	if (typeof value === 'string') return [value];
	if (Array.isArray(value)) return value.flatMap(frontmatterStrings);
	if (value && typeof value === 'object') return Object.values(value).flatMap(frontmatterStrings);
	return [];
}

export function collectProfileDocuments(app: App, person: TFile, markdown: string): ProfileDocument[] {
	const cache = app.metadataCache;
	const fmOf = (file: TFile): Record<string, unknown> =>
		(cache.getFileCache(file)?.frontmatter ?? {}) as Record<string, unknown>;
	const resolve = (source: TFile, link: string): TFile | null =>
		cache.getFirstLinkpathDest(link, source.path);
	const linksFrom = (source: TFile, value: unknown, allowPaths = false): TFile[] => {
		const result: TFile[] = [];
		for (const text of frontmatterStrings(value)) {
			for (const link of links(text)) {
				const file = resolve(source, link);
				if (file) result.push(file);
			}
			if (allowPaths && !text.includes('[[') && /\.[a-z0-9]+$/i.test(text.trim())) {
				const file = resolve(source, text.trim());
				if (file) result.push(file);
			}
		}
		return result;
	};
	const isPerson = (file: TFile): boolean => {
		const fm = fmOf(file);
		return fm.cr_type === 'person' || fm.tipo === 'pessoa' || fm.type === 'pessoa';
	};
	const isIndex = (file: TFile): boolean => /^(leia-me|readme)$/i.test(file.basename);
	const isDocumentNote = (file: TFile): boolean => {
		if (file.extension.toLowerCase() !== 'md') return false;
		const fm = fmOf(file);
		if (isPerson(file) || isIndex(file)) return false;
		const tags = Array.isArray(fm.tags) ? fm.tags : typeof fm.tags === 'string' ? fm.tags.split(/[,\s]+/) : [];
		return fm.type === 'documento' || fm.type === 'document' ||
			fm.cr_type === 'document' || fm.cr_type === 'source' ||
			tags.includes('documento') ||
			/(^|\/)Documentos\//.test(file.path);
	};

	const candidates = new Map<string, TFile>();
	const photos = new Set<string>();
	const fm = fmOf(person);
	for (const key of ['foto', 'photo', 'avatar']) {
		for (const file of linksFrom(person, fm[key], true)) photos.add(file.path);
	}

	const add = (file: TFile | null, explicit = false): void => {
		if (!file || file.path === person.path || isPerson(file)) return;
		if (file.extension.toLowerCase() === 'md') {
			if (isDocumentNote(file) || (explicit && !isIndex(file))) {
				candidates.set(file.path, file);
			}
		} else {
			// Profile portraits are not research documents unless explicitly listed.
			if (!explicit && (photos.has(file.path) || /(^|\/)Fotos\//.test(file.path))) return;
			candidates.set(file.path, file);
		}
	};

	for (const path of Object.keys(cache.resolvedLinks?.[person.path] ?? {})) {
		const file = app.vault.getAbstractFileByPath(path);
		if (file instanceof TFile) add(file);
	}

	// Read the current note as well, including frontmatter links and recent edits.
	const bodyMatch = markdown.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
	const body = bodyMatch ? markdown.slice(bodyMatch[0].length) : markdown;
	let explicitSection = false;
	for (const line of body.split(/\r?\n/)) {
		const heading = line.match(/^#{1,2}\s+(.+?)\s*$/);
		if (heading) {
			explicitSection = /^(documentos|documents|fontes|sources|anexos|attachments|m[ií]dia|media)$/i.test(heading[1]);
			continue;
		}
		for (const link of links(line)) add(resolve(person, link), explicitSection);
	}
	for (const [key, value] of Object.entries(fm)) {
		if (['foto', 'photo', 'avatar'].includes(key)) continue;
		const explicit = DOCUMENT_FIELDS.has(key.toLowerCase());
		for (const file of linksFrom(person, value, explicit)) add(file, explicit);
	}

	for (const [sourcePath, targets] of Object.entries(cache.resolvedLinks ?? {})) {
		if (!targets[person.path]) continue;
		const source = app.vault.getAbstractFileByPath(sourcePath);
		if (source instanceof TFile && isDocumentNote(source)) add(source);
	}
	// Document notes identify their people in the "pessoas" frontmatter list.
	for (const source of app.vault.getMarkdownFiles()) {
		if (!isDocumentNote(source)) continue;
		const docFm = fmOf(source);
		const people = [docFm.pessoas, docFm.pessoa, docFm.people, docFm.person];
		if (linksFrom(source, people).some(file => file.path === person.path)) add(source);
	}

	const result = new Map<string, ProfileDocument>();
	const put = (file: TFile, title: string): void => {
		if (result.has(file.path)) return;
		const ext = file.extension.toLowerCase();
		const kind = ext === 'pdf' ? 'pdf' : IMAGES.has(ext) ? 'image' : ext === 'md' ? 'note' : 'file';
		result.set(file.path, {
			path: file.path,
			title,
			kind,
			thumbnailUrl: kind === 'image' ? app.vault.getResourcePath(file) : null,
		});
	};

	// A document note and the file embedded in it represent one document.
	for (const file of candidates.values()) {
		if (file.extension.toLowerCase() !== 'md') continue;
		const docFm = fmOf(file);
		const title = typeof docFm.title === 'string' && docFm.title.trim() ? docFm.title.trim() : file.basename;
		const attachments: TFile[] = [];
		if (isDocumentNote(file)) {
			const meta = cache.getFileCache(file);
			for (const embed of meta?.embeds ?? []) {
				const target = resolve(file, embed.link.split('#')[0]);
				if (target && target.extension.toLowerCase() !== 'md') attachments.push(target);
			}
			for (const target of linksFrom(file, [
				docFm.arquivo, docFm.arquivos, docFm.file, docFm.files,
				docFm.anexo, docFm.anexos, docFm.attachment, docFm.attachments,
			], true)) {
				if (target.extension.toLowerCase() !== 'md') attachments.push(target);
			}
		}
		const unique = [...new Map(attachments.map(a => [a.path, a])).values()];
		if (unique.length === 0) put(file, title);
		else unique.forEach((attachment, i) => put(attachment, unique.length === 1 ? title : title + ' (' + String(i + 1) + ')'));
	}
	for (const file of candidates.values()) {
		if (file.extension.toLowerCase() !== 'md') put(file, file.basename);
	}
	return [...result.values()].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
}
