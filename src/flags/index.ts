/**
 * Flag rendering. Default `svg`: inline SVG from a per-flag lazy chunk, cached
 * after the first load. `url`: an <img> from `flagUrl` (the package ships the
 * files in dist/flags), used by the script-tag build. `emoji`: regional-indicator emoji (Windows shows
 * letters instead). `none`: no flags.
 */
import { FLAG_LOADERS } from './loaders.generated';

export type FlagMode = 'svg' | 'url' | 'emoji' | 'none';

const svgCache = new Map<string, string | Promise<string>>();

export const emojiFlag = (iso2: string): string =>
    String.fromCodePoint(...[...iso2.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

export function loadFlagSvg(iso2: string): string | Promise<string> {
    const hit = svgCache.get(iso2);
    if (hit !== undefined) return hit;
    const loader = FLAG_LOADERS[iso2];
    if (!loader) return '';
    const p = loader().then(
        (m) => (svgCache.set(iso2, m.default), m.default),
        () => (svgCache.delete(iso2), ''),
    );
    svgCache.set(iso2, p);
    return p;
}

export const hasSvgFlags = (): boolean => Object.keys(FLAG_LOADERS).length > 0;

/** Fill `el` with the flag for `iso2`. Safe to call repeatedly; last call wins. */
export function paintFlag(el: HTMLElement, iso2: string | null, mode: FlagMode, flagUrl: string): void {
    el.dataset.iso2 = iso2 ?? '';
    if (!iso2 || mode === 'none') {
        el.textContent = '';
        return;
    }
    if (mode === 'emoji') {
        el.textContent = emojiFlag(iso2);
        return;
    }
    if (mode === 'url' || !hasSvgFlags()) {
        // No SVG chunks and no URL configured: fall back to emoji rather than a broken image.
        if (!flagUrl) {
            el.textContent = emojiFlag(iso2);
            return;
        }
        const img = document.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = flagUrl.replace('{iso2}', iso2).replace('{ISO2}', iso2.toUpperCase());
        el.replaceChildren(img);
        return;
    }
    const svg = loadFlagSvg(iso2);
    if (typeof svg === 'string') {
        el.innerHTML = svg;
        return;
    }
    void svg.then((s) => {
        if (el.dataset.iso2 === iso2) el.innerHTML = s;
    });
}
