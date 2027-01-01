/** Sex markers and MyHeritage-style silhouettes for heritage avatars. */

export type HeritageSex = 'M' | 'F' | 'U';

export function normalizeHeritageSex(sex: string | null | undefined): HeritageSex {
	const value = String(sex ?? '').trim().toLowerCase();
	if (value === 'm' || value === 'male' || value === 'masculino' || value === 'homem') return 'M';
	if (value === 'f' || value === 'female' || value === 'feminino' || value === 'mulher') return 'F';
	return 'U';
}

export function sexClass(sex: string | null | undefined): string {
	const normalized = normalizeHeritageSex(sex);
	if (normalized === 'M') return 'is-sex-male';
	if (normalized === 'F') return 'is-sex-female';
	return 'is-sex-unknown';
}

const MALE = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="var(--cr-silhouette-bg, #ececec)"/><path d="M18.5 27.5c0-9.2 5.6-15.2 13.5-15.2s13.5 6 13.5 15.2c0 2.2-.4 4.2-1.1 6" fill="var(--cr-silhouette-hair, #b7b7b7)"/><ellipse cx="19.2" cy="30.2" rx="2.3" ry="3.4" fill="var(--cr-silhouette-skin, #cfcfcf)"/><ellipse cx="44.8" cy="30.2" rx="2.3" ry="3.4" fill="var(--cr-silhouette-skin, #cfcfcf)"/><path d="M21.2 28.2c.2-7.4 4.6-12.2 10.8-12.2s10.6 4.8 10.8 12.2c.2 6.2-2.2 12.4-6.4 14.6-1.4.8-3 1.2-4.4 1.2s-3-.4-4.4-1.2c-4.2-2.2-6.6-8.4-6.4-14.6z" fill="var(--cr-silhouette-skin, #cfcfcf)"/><path d="M20.4 24.8c1.2-7.2 5.8-11.4 11.6-11.4 6.2 0 10.6 4.4 11.6 11.2-2.2-2.6-5.2-4.2-8.2-4.4-1.6 1.8-4.2 2.8-7.2 2.6-2.6-.2-5.2.6-7.8 2z" fill="var(--cr-silhouette-hair, #b7b7b7)"/><path d="M28.2 42.6c.2 2.4.1 4.2-.6 5.6h8.8c-.7-1.4-.8-3.2-.6-5.6" fill="var(--cr-silhouette-skin, #cfcfcf)"/><path d="M12 64c1.2-8.6 6.4-13.4 14.2-15.2 1.6 2.2 3.6 3.3 5.8 3.3s4.2-1.1 5.8-3.3C45.6 50.6 50.8 55.4 52 64z" fill="var(--cr-silhouette-cloth-male, #8eabc4)"/><path d="M26.4 48.8c1.5 2.4 3.4 3.6 5.6 3.6s4.1-1.2 5.6-3.6c-1.2 3.2-3.2 4.8-5.6 4.8s-4.4-1.6-5.6-4.8z" fill="var(--cr-silhouette-bg, #ececec)"/></svg>';
const FEMALE = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="var(--cr-silhouette-bg, #ececec)"/><path d="M14.5 36c-.8-12.5 5.4-23.2 17.5-23.2S50.2 23.2 49.4 36.2c-.4 6.2-2.2 12.2-4.6 16.6H19.2c-2.4-4.6-4.2-10.6-4.7-16.8z" fill="var(--cr-silhouette-hair, #b7b7b7)"/><path d="M22.2 29.4c.4-7.2 4.2-11.6 9.8-11.6s9.4 4.4 9.8 11.6c.3 6.4-2.4 12.2-6.2 14.2-1.2.6-2.4.9-3.6.9s-2.4-.3-3.6-.9c-3.8-2-6.5-7.8-6.2-14.2z" fill="var(--cr-silhouette-skin, #cfcfcf)"/><path d="M21.6 27.6c1.6-8.2 5.8-12.6 10.4-12.6 5.2 0 9.2 4.6 10.6 12.2-2.4-3.4-5.4-5.2-8.2-5.4-2.2 2.4-5.4 3.8-8.4 3.6-1.6-.1-3.2.6-4.4 2.2z" fill="var(--cr-silhouette-hair, #b7b7b7)"/><path d="M17.4 40.6C17.8 45.4 18.9 49.6 20.2 51.9C20.7 52.8 21.4 52.6 21.7 51.7C22.4 48.4 22.6 44.5 22.2 40.1C20.6 40.4 19 40.6 17.4 40.6Z" fill="var(--cr-silhouette-hair, #b7b7b7)"/><path d="M46.6 40.6C46.2 45.4 45.1 49.6 43.8 51.9C43.3 52.8 42.6 52.6 42.3 51.7C41.6 48.4 41.4 44.5 41.8 40.1C43.4 40.4 45 40.6 46.6 40.6Z" fill="var(--cr-silhouette-hair, #b7b7b7)"/><path d="M28.4 43.2c.2 2.2 0 3.8-.7 5.2h8.6c-.7-1.4-.9-3-.7-5.2" fill="var(--cr-silhouette-skin, #cfcfcf)"/><path d="M13.2 64c1.4-7.8 6.6-12.2 13.8-14 1.5 1.8 3.2 2.7 5 2.7s3.5-.9 5-2.7c7.2 1.8 12.4 6.2 13.8 14z" fill="var(--cr-silhouette-cloth-female, #d3a3b0)"/></svg>';
const UNKNOWN = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="var(--cr-silhouette-bg, #ececec)"/><ellipse cx="32" cy="25.5" rx="10.2" ry="11.4" fill="var(--cr-silhouette-skin, #cfcfcf)"/><path d="M28.4 36.2c.2 2.4 0 4.2-.8 5.6h8.8c-.8-1.4-1-3.2-.8-5.6" fill="var(--cr-silhouette-skin, #cfcfcf)"/><path d="M13.5 64c1.4-8.4 7-13.2 14.4-15 1.3 1.8 2.8 2.6 4.1 2.6s2.8-.8 4.1-2.6c7.4 1.8 13 6.6 14.4 15z" fill="var(--cr-silhouette-cloth, #c4c4c4)"/></svg>';

let silhouetteSequence = 0;

export function silhouetteSvg(sex: string | null | undefined): string {
	const normalized = normalizeHeritageSex(sex);
	const svg = normalized === 'M' ? MALE : normalized === 'F' ? FEMALE : UNKNOWN;
	const id = 'cr-silhouette-clip-' + String(++silhouetteSequence);
	const body = svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
	return '<svg viewBox="0 0 64 64" width="64" height="64" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
		'<defs><clipPath id="' + id + '" clipPathUnits="userSpaceOnUse"><circle cx="32" cy="32" r="32"/></clipPath></defs>' +
		'<g clip-path="url(#' + id + ')">' + body + '</g></svg>';
}

export function markAvatarSex(el: HTMLElement, sex: string | null | undefined): void {
	el.classList.remove('is-sex-male', 'is-sex-female', 'is-sex-unknown');
	el.classList.add(sexClass(sex));
}

export function fillSilhouette(el: HTMLElement, sex: string | null | undefined): void {
	const wrap = el.ownerDocument.createElement('span');
	wrap.className = 'cr-sex-silhouette';
	wrap.setAttribute('aria-hidden', 'true');
	wrap.innerHTML = silhouetteSvg(sex);
	el.appendChild(wrap);
}

export function silhouetteDataUri(sex: string | null | undefined, dark = false): string {
	let svg = silhouetteSvg(sex);
	const palette = dark
		? { bg: '#3a3a3a', skin: '#bdbdbd', hair: '#9a9a9a', cloth: '#a8a8a8' }
		: { bg: '#ececec', skin: '#cfcfcf', hair: '#b0b0b0', cloth: '#c2c2c2' };
	const sexKey = normalizeHeritageSex(sex);
	const cloth = sexKey === 'M'
		? (dark ? '#7f9bb3' : '#8eabc4')
		: sexKey === 'F'
			? (dark ? '#c49aa6' : '#d3a3b0')
			: palette.cloth;
	svg = svg
		.replace(/var\(--cr-silhouette-bg, #[0-9a-fA-F]+\)/g, palette.bg)
		.replace(/var\(--cr-silhouette-skin, #[0-9a-fA-F]+\)/g, palette.skin)
		.replace(/var\(--cr-silhouette-hair, #[0-9a-fA-F]+\)/g, palette.hair)
		.replace(/var\(--cr-silhouette-cloth-male, #[0-9a-fA-F]+\)/g, cloth)
		.replace(/var\(--cr-silhouette-cloth-female, #[0-9a-fA-F]+\)/g, cloth)
		.replace(/var\(--cr-silhouette-cloth, #[0-9a-fA-F]+\)/g, cloth);
	svg = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
	return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
