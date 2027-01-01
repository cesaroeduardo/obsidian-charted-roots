import { describe, expect, it } from 'vitest';
import {
	avatarCandidateRefs,
	avatarInitials,
	extractMediaLink,
	resolveAvatarFile,
	resolvePersonAvatarFile,
	type AvatarFile,
	type AvatarLookup,
} from '../src/ui/views/heritage-tree/heritage-avatar';

const NOTE = '02 - Areas/Família/Árvore genealógica/Pessoas/Elisa Silvestrin.md';
const PHOTO = '02 - Areas/Família/Árvore genealógica/Fotos/MyHeritage/Elisa Silvestrin - Elisa Silvestrin.jpg';
const LINK = 'Fotos/MyHeritage/Elisa Silvestrin - Elisa Silvestrin.jpg';

function file(path: string): AvatarFile {
	return { path };
}

describe('heritage avatar resolution', () => {
	it('unwraps quoted wikilinks, embeds, and plain paths with spaces and accents', () => {
		expect(extractMediaLink(`"[[${LINK}]]"`)).toBe(LINK);
		expect(extractMediaLink(`![[${LINK}]]`)).toBe(LINK);
		expect(extractMediaLink(LINK)).toBe(LINK);
		expect(extractMediaLink('[[Fotos/José da Silva.jpg|José]]')).toBe('Fotos/José da Silva.jpg');
	});

	it('prefers foto over media, and keeps only images', () => {
		const refs = avatarCandidateRefs({
			foto: `[[${LINK}]]`,
			media: ['[[Notas/biografia.md]]', `[[${LINK}]]`, '[[Fotos/outra.png]]'],
		});
		expect(refs[0]).toBe(`[[${LINK}]]`);
		expect(refs).toContain('[[Fotos/outra.png]]');
		expect(refs.some(ref => ref.includes('.md'))).toBe(false);
	});

	it('resolves a parent-folder relative wikilink from the person note path', () => {
		const calls: Array<{ link: string; source: string }> = [];
		const lookup: AvatarLookup = {
			getByPath: (path) => (path === PHOTO ? file(PHOTO) : null),
			getFirstLinkpathDest: (link, source) => {
				calls.push({ link, source });
				return null;
			},
		};

		const resolved = resolveAvatarFile(`"[[${LINK}]]"`, NOTE, lookup);
		expect(resolved?.path).toBe(PHOTO);
		expect(calls[0]).toEqual({ link: LINK, source: NOTE });
		expect(calls.some(call => call.source === '')).toBe(false);
	});

	it('uses getFirstLinkpathDest from the person note when that resolves', () => {
		const photo = file(PHOTO);
		const lookup: AvatarLookup = {
			getByPath: () => null,
			getFirstLinkpathDest: (link, source) => (source === NOTE && link === LINK ? photo : null),
		};
		expect(resolveAvatarFile(`![[${LINK}]]`, NOTE, lookup)).toBe(photo);
	});

	it('resolves foto first, then media, including a plain accented filename', () => {
		const accented = '02 - Areas/Família/Árvore genealógica/Fotos/José.png';
		const lookup: AvatarLookup = {
			getByPath: (path) => (path.endsWith('José.png') || path === accented ? file(accented) : null),
			getFirstLinkpathDest: () => null,
		};
		const resolved = resolvePersonAvatarFile({
			frontmatter: {
				media: ['[[Fotos/MyHeritage/Elisa Silvestrin - Elisa Silvestrin.jpg]]'],
				foto: 'José.png',
			},
			sourcePath: NOTE,
			lookup,
		});
		expect(resolved?.path).toBe(accented);
	});

	it('builds initials and skips particles', () => {
		expect(avatarInitials('Elisa Silvestrin')).toBe('ES');
		expect(avatarInitials('Eduardo de Cesaro')).toBe('EC');
		expect(avatarInitials('Giovanni (João) Rodegher')).toBe('GR');
	});
});
