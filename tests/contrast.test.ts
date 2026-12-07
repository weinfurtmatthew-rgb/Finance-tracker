import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Every pair of text and background colors the stylesheet's tokens make is readable: 4.5:1 for text, in
 * light and dark, for the default accent and each one you can pick (WCAG 2.2 AA; Apple asks the same).
 */
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

type RGBA = [number, number, number, number];

/** The declarations of the first block that starts with `head` (searching from `from`). */
function block(head: string, from = 0): Record<string, string> {
  const start = css.indexOf(head, from);
  if (start < 0) throw new Error(`no block ${head}`);
  let i = css.indexOf('{', start) + 1;
  let depth = 1;
  const begin = i;
  while (depth && i < css.length) {
    if (css[i] === '{') depth++;
    if (css[i] === '}') depth--;
    i++;
  }
  const body = css.slice(begin, i - 1);
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

function parse(c: string): RGBA {
  const hex = c.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as RGBA;
  const rgb = c.match(/^rgba?\(([^)]+)\)$/);
  if (rgb) {
    const [r, g, b, a = '1'] = rgb[1].split(',').map((x) => x.trim());
    return [Number(r), Number(g), Number(b), Number(a)];
  }
  throw new Error(`can't read color ${c}`);
}

const over = (top: RGBA, bottom: RGBA): RGBA => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1) as RGBA;
const lum = ([r, g, b]: RGBA) =>
  [r, g, b].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
function ratio(fg: RGBA, bg: RGBA) {
  const a = lum(over(fg, bg));
  const b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const light = block(':root {');
const darkAt = css.indexOf('@media (prefers-color-scheme: dark)');
const dark = { ...light, ...block(':root {', darkAt) };
const accentsAt = css.indexOf('/* ---- Accent colors');
const accentIds = [...css.slice(accentsAt).matchAll(/:root\[data-accent='(\w+)'\] \{/g)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i);
const accentDarkAt = css.indexOf('@media (prefers-color-scheme: dark)', accentsAt);

const themes: [string, Record<string, string>][] = [
  ['light', light],
  ['dark', dark],
];
for (const id of accentIds) {
  themes.push([`light, ${id}`, { ...light, ...block(`:root[data-accent='${id}'] {`, accentsAt) }]);
  themes.push([`dark, ${id}`, { ...dark, ...block(`:root[data-accent='${id}'] {`, accentsAt), ...block(`:root[data-accent='${id}'] {`, accentDarkAt) }]);
}

describe('contrast of the color tokens', () => {
  it('finds the themes', () => {
    expect(accentIds).toEqual(['blue', 'violet', 'green', 'pink', 'graphite']);
  });
  for (const [name, t] of themes) {
    it(`${name}: text, secondary text, the accent and status colors read at 4.5:1 on the page and on cards`, () => {
      const c = (k: string) => parse(t[k]);
      const misses: string[] = [];
      for (const bg of ['--bg', '--surface', '--control']) {
        for (const fg of ['--text', '--ink-2', '--text-2', '--tint', '--green', '--red']) {
          const r = ratio(c(fg), c(bg));
          if (r < 4.5) misses.push(`${fg} on ${bg}: ${r.toFixed(2)}`);
        }
      }
      // White text on the accent's fill, and the page color on the inverted (primary) button.
      const white: RGBA = [255, 255, 255, 1];
      if (ratio(white, c('--tint-strong')) < 4.5) misses.push(`white on --tint-strong: ${ratio(white, c('--tint-strong')).toFixed(2)}`);
      if (ratio(c('--bg'), c('--text')) < 4.5) misses.push('primary button');
      expect(misses).toEqual([]);
    });
  }
});
