import { describe, expect, it } from 'vitest';
import { parseSocialLinks } from '../src/ui/views/heritage-tree/person-profile-social';

describe('person profile social links', () => {
	it('reads all supported frontmatter fields', () => {
		const fm = {
			instagram: 'https://www.instagram.com/rubia.giongo/',
			facebook: 'https://www.facebook.com/rubia',
			linkedin: 'https://www.linkedin.com/in/rubia',
			youtube: 'https://www.youtube.com/@rubia',
			x: 'https://x.com/rubia',
			threads: 'https://www.threads.net/@rubia',
			tiktok: 'https://www.tiktok.com/@rubia',
			github: 'https://github.com/rubia',
			site: 'https://www.example.com/',
		};
		const links = parseSocialLinks(fm, '');
		expect(links.map(l => l.network)).toEqual(Object.keys(fm));
		expect(links[0].tooltip).toBe('@rubia.giongo');
		expect(links[2].tooltip).toBe('@rubia');
		expect(links[8].tooltip).toBe('example.com');
	});

	it('prefers frontmatter and falls back independently for each network', () => {
		const body = '---\ninstagram: https://www.instagram.com/front/\n---\n'
			+ 'Instagram: [old](https://www.instagram.com/old/)\n'
			+ '- **GitHub:** [rubia](https://github.com/rubia)\n'
			+ 'Twitter: [rubia](https://twitter.com/rubia)';
		const links = parseSocialLinks({ instagram: 'https://www.instagram.com/new/' }, body);
		expect(links.map(l => [l.network, l.tooltip])).toEqual([
			['instagram', '@new'],
			['x', '@rubia'],
			['github', '@rubia'],
		]);
	});

	it('ignores empty and unsafe values', () => {
		expect(parseSocialLinks({ instagram: '', facebook: null, site: 'javascript:alert(1)', x: 'javascript:alert(1)' }, '')).toEqual([]);
	});
});
