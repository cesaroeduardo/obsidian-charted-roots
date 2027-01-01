/**
 * Resolve a person photo for heritage-tree avatars.
 *
 * `foto` (raw or aliased onto media) wins, then the first image in `media`.
 * Wikilinks are resolved with metadataCache.getFirstLinkpathDest from the
 * person note path. Paths written relative to the notes' parent folder
 * (sibling of `Pessoas/`, e.g. `Fotos/MyHeritage/...`) are tried next.
 */

import { parseMediaRefs } from '../../../core/media-service';

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg|avif|tiff?)$/i;

export interface AvatarFile {
	path: string;
}

export interface AvatarLookup {
	getByPath: (path: string) => AvatarFile | null;
	getFirstLinkpathDest: (linkpath: string, sourcePath: string) => AvatarFile | null;
}

/** Strip quotes, embeds (`![[...]]`) and wikilink wrappers. */
export function extractMediaLink(raw: string): string {
	let value = raw.trim();
	if (
		(value.startsWith('"') && value.endsWith('"')) ||
		(value.startsWith("'") && value.endsWith("'"))
	) {
		value = value.slice(1, -1).trim();
	}
	if (value.startsWith('![[') && value.endsWith(']]')) {
		value = value.slice(1);
	}
	const wikilink = value.match(/^\[\[([^\]|]+)(?:\|[^\]]+)?\]\]$/);
	if (wikilink) {
		return wikilink[1].trim();
	}
	return value;
}

export function isImageRef(ref: string): boolean {
	return IMAGE_EXT.test(extractMediaLink(ref));
}

/**
 * Photo candidates: `foto` first (including when an alias stores it under that key),
 * then image entries in `media`.
 */
export function avatarCandidateRefs(frontmatter: Record<string, unknown> | undefined | null): string[] {
	if (!frontmatter) return [];
	const refs: string[] = [];
	const push = (value: unknown) => {
		for (const ref of parseMediaRefs(value)) {
			if (isImageRef(ref) && !refs.includes(ref)) {
				refs.push(ref);
			}
		}
	};
	if (frontmatter.foto !== undefined) {
		push(frontmatter.foto);
	}
	if (frontmatter.media !== undefined) {
		push(frontmatter.media);
	}
	return refs;
}

function parentOf(path: string): string {
	const slash = path.lastIndexOf('/');
	return slash >= 0 ? path.slice(0, slash) : '';
}

/**
 * Resolve one media ref to a vault file.
 * `sourcePath` is the person note path (never the vault root `''`).
 */
export function resolveAvatarFile(
	ref: string,
	sourcePath: string,
	lookup: AvatarLookup
): AvatarFile | null {
	const link = extractMediaLink(ref);
	if (!link || !sourcePath) return null;

	const direct = lookup.getByPath(link);
	if (direct) return direct;

	const fromNote = lookup.getFirstLinkpathDest(link, sourcePath);
	if (fromNote) return fromNote;

	const noteDir = parentOf(sourcePath);
	const parentDir = parentOf(noteDir);
	const relative = link.replace(/^\.\//, '');

	if (parentDir) {
		const fromParent = lookup.getFirstLinkpathDest(link, `${parentDir}/_`);
		if (fromParent) return fromParent;
		const joined = lookup.getByPath(`${parentDir}/${relative}`);
		if (joined) return joined;
	}

	if (noteDir) {
		const besideNote = lookup.getByPath(`${noteDir}/${relative}`);
		if (besideNote) return besideNote;
	}

	const base = link.split('/').pop();
	if (base && base !== link) {
		return lookup.getFirstLinkpathDest(base, sourcePath);
	}
	return null;
}

/** First resolvable image from frontmatter, then optional already-parsed media refs. */
export function resolvePersonAvatarFile(options: {
	frontmatter?: Record<string, unknown> | null;
	mediaFallback?: string[] | null;
	sourcePath: string;
	lookup: AvatarLookup;
}): AvatarFile | null {
	const fromFm = avatarCandidateRefs(options.frontmatter);
	const fallback = (options.mediaFallback ?? []).filter(ref => isImageRef(ref) && !fromFm.includes(ref));
	for (const ref of [...fromFm, ...fallback]) {
		const file = resolveAvatarFile(ref, options.sourcePath, options.lookup);
		if (file) return file;
	}
	return null;
}

/** Two-letter initials, skipping Portuguese particles. */
export function avatarInitials(name: string): string {
	const cleaned = name.replace(/\([^)]*\)/g, ' ').trim();
	const particles = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'di', 'del', 'van', 'von']);
	const parts = cleaned.split(/\s+/).filter(part => part && !particles.has(part.toLowerCase()));
	const letters = (parts.length > 0 ? parts : cleaned.split(/\s+/))
		.slice(0, 2)
		.map(part => part[0]?.toUpperCase() ?? '');
	return letters.join('') || '?';
}
