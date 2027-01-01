import { describe, expect, it } from 'vitest';
import { parseSocialLinks } from '../src/ui/views/heritage-tree/person-profile-social';

describe('person profile social links', () => {
	it('reads all supported frontmatter fields', () => {
		const fm = {
			instagram: 'https://www.instagram.com/olivia.demo/',
			facebook: 'https://www.facebook.com/oliviademo',
			linkedin: 'https://www.linkedin.com/in/oliviademo',
			youtube: 'https://www.youtube.com/@oliviademo',
			x: 'https://x.com/oliviademo',
			threads: 'https://www.threads.net/@oliviademo',
			tiktok: 'https://www.tiktok.com/@oliviademo',
			github: 'https://github.com/oliviademo',
			site: 'https://www.example.com/',
		};
		const links = parseSocialLinks(fm, '');
		expect(links.map(l => l.network)).toEqual(Object.keys(fm));
		expect(links[0].tooltip).toBe('@olivia.demo');
		expect(links[2].tooltip).toBe('@oliviademo');
		expect(links[8].tooltip).toBe('example.com');
	});

	it('prefers frontmatter and falls back independently for each network', () => {
		const body = '---\ninstagram: https://www.instagram.com/front/\n---\n'
			+ 'Instagram: [old](https://www.instagram.com/old/)\n'
			+ '- **GitHub:** [oliviademo](https://github.com/oliviademo)\n'
			+ 'Twitter: [oliviademo](https://twitter.com/oliviademo)';
		const links = parseSocialLinks({ instagram: 'https://www.instagram.com/new/' }, body);
		expect(links.map(l => [l.network, l.tooltip])).toEqual([
			['instagram', '@new'],
			['x', '@oliviademo'],
			['github', '@oliviademo'],
		]);
	});

	it('ignores empty and unsafe values', () => {
		expect(parseSocialLinks({ instagram: '', facebook: null, site: 'javascript:alert(1)', x: 'javascript:alert(1)' }, '')).toEqual([]);
	});
});
