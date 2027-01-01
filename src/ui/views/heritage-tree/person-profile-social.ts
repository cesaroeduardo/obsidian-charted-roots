export type SocialNetwork = 'instagram' | 'facebook' | 'linkedin' | 'youtube' | 'x' | 'threads' | 'tiktok' | 'github' | 'site';

export interface ProfileSocialLink {
	network: SocialNetwork;
	label: string;
	url: string;
	tooltip: string;
}

const NETWORKS: Array<{ id: SocialNetwork; label: string; base: string }> = [
	{ id: 'instagram', label: 'Instagram', base: 'https://www.instagram.com/' },
	{ id: 'facebook', label: 'Facebook', base: 'https://www.facebook.com/' },
	{ id: 'linkedin', label: 'LinkedIn', base: 'https://www.linkedin.com/in/' },
	{ id: 'youtube', label: 'YouTube', base: 'https://www.youtube.com/@' },
	{ id: 'x', label: 'X', base: 'https://x.com/' },
	{ id: 'threads', label: 'Threads', base: 'https://www.threads.net/@' },
	{ id: 'tiktok', label: 'TikTok', base: 'https://www.tiktok.com/@' },
	{ id: 'github', label: 'GitHub', base: 'https://github.com/' },
	{ id: 'site', label: 'Site', base: '' },
];

function stripBody(markdown: string): string {
	const match = markdown.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
	return match ? markdown.slice(match[0].length) : markdown;
}

function normalizeUrl(network: typeof NETWORKS[number], value: unknown): string | null {
	if (typeof value !== 'string') return null;
	let raw = value.trim();
	if (!raw) return null;
	const markdown = raw.match(/^\[[^\]]*\]\((https?:\/\/[^)\s]+)\)$/i);
	if (markdown) raw = markdown[1];
	if (raw.startsWith('<') && raw.endsWith('>')) raw = raw.slice(1, -1).trim();

	let candidate = raw;
	if (/^https?:\/\//i.test(raw)) {
		candidate = raw;
	} else if (network.id === 'site') {
		if (/[\s:@]/.test(raw) && !/^[^\s/@]+\.[^\s/]+:\d+(?:\/|$)/.test(raw)) return null;
		if (!/^[^\s/:]+\.[^\s/]+(?::\d+)?(?:[/?#].*)?$/.test(raw)) return null;
		candidate = 'https://' + raw;
	} else if (/^[a-z][a-z\d+.-]*:/i.test(raw)) {
		return null;
	} else if (/^(?:www\.)?(?:instagram\.com|facebook\.com|fb\.com|linkedin\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|threads\.net|threads\.com|tiktok\.com|github\.com)(?:\/|$)/i.test(raw)) {
		candidate = 'https://' + raw;
	} else {
		const handle = raw.replace(/^@/, '');
		if (!handle || /[\s/?#:]/.test(handle)) return null;
		candidate = network.base + encodeURIComponent(handle);
	}
	try {
		const url = new URL(candidate);
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
		return url.href;
	} catch {
		return null;
	}
}

function tooltipFor(network: SocialNetwork, url: string): string {
	const parsed = new URL(url);
	const host = parsed.hostname.replace(/^www\./i, '');
	if (network === 'site') return host;
	const parts = parsed.pathname.split('/').filter(Boolean);
	let handle = parts[0] || '';
	if (network === 'linkedin' && ['in', 'company', 'pub', 'school'].includes(handle.toLowerCase())) {
		handle = parts[1] || '';
	} else if (network === 'youtube' && ['channel', 'c', 'user'].includes(handle.toLowerCase())) {
		handle = parts[1] || '';
	} else if (network === 'facebook' && handle.toLowerCase() === 'profile.php') {
		return host;
	}
	try {
		handle = decodeURIComponent(handle).replace(/^@/, '');
	} catch {
		handle = handle.replace(/^@/, '');
	}
	return handle ? '@' + handle : host;
}

export function parseSocialLinks(frontmatter: Record<string, unknown> | null | undefined, markdown: string): ProfileSocialLink[] {
	const fm = frontmatter ?? {};
	const body = stripBody(markdown);
	const lines = body.split(/\r?\n/);
	const result: ProfileSocialLink[] = [];

	for (const network of NETWORKS) {
		let url = normalizeUrl(network, fm[network.id]);
		if (!url && network.id === 'x') url = normalizeUrl(network, fm.twitter);
		if (!url && network.id === 'site') url = normalizeUrl(network, fm.website);

		if (!url) {
			for (const line of lines) {
				const match = line.match(/^\s*(?:[-*+]\s+)?(?:\*\*|__)?([^:*_\n]+?)(?:\*\*|__)?\s*:\s*(?:\*\*|__)?\s*(.+?)\s*$/);
				if (!match) continue;
				const name = match[1].trim().toLowerCase();
				const matches = name === network.id
					|| (network.id === 'x' && ['twitter', 'x (twitter)', 'twitter (x)', 'x/twitter', 'twitter/x'].includes(name))
					|| (network.id === 'site' && ['website', 'página web'].includes(name));
				if (!matches) continue;
				const value = match[2].trim();
				const linked = value.match(/^\[[^\]]*\]\(\s*<?(https?:\/\/[^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/i);
				const bare = value.match(/^<?(https?:\/\/[^\s>]+)>?(?:\s|$)/i);
				url = normalizeUrl(network, linked?.[1] ?? bare?.[1] ?? value);
				if (url) break;
			}
		}
		if (url) result.push({ network: network.id, label: network.label, url, tooltip: tooltipFor(network.id, url) });
	}
	return result;
}
