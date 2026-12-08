import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Every pair of text and background colors the stylesheet's tokens make is readable: 4.5:1 for text, in
 * light and dark, for the default accent and each one you can pick (WCAG 2.2 AA; Apple asks the same). That
 * includes where the page is lit: the accent's glow at its brightest, a card's lit corner, a pill, and the
 * accent's gradient behind white text.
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

/** An `r, g, b` token (like --accent-glow) as a color with the given opacity. */
const triplet = (v: string, alpha: number): RGBA => [...v.split(',').map((x) => Number(x.trim())), alpha] as RGBA;
/** The opaque color stops of a gradient token. */
const stops = (v: string) => [...v.matchAll(/#[0-9a-f]{6}\b/gi)].map((m) => parse(m[0]));
/** Its see-through stops that show (more than 0 opacity), which may only be black: shading over the opaque ones, never light. */
const veils = (v: string) => [...v.matchAll(/rgba\([^)]+\)/g)].map((m) => parse(m[0])).filter((c) => c[3] > 0);
/** A token's value, following `var(--other)` to the other token's. */
const resolve = (t: Record<string, string>, v: string): string => {
  const ref = v.match(/^var\((--[\w-]+)\)$/);
  return ref ? resolve(t, t[ref[1]]) : v;
};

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
  it('white text reads on both colors of every Year in Review story', () => {
    const themes = [...css.matchAll(/\.theme-(\w+) \{ --g1: (#[0-9a-f]{6}); --g2: (#[0-9a-f]{6}); \}/gi)];
    expect(themes.length).toBe(8);
    const white: RGBA = [255, 255, 255, 1];
    const misses = themes.flatMap(([, name, g1, g2]) => [g1, g2].filter((g) => ratio(white, parse(g)) < 4.5).map((g) => `${name} ${g}`));
    expect(misses).toEqual([]);
  });

  it('white text reads on every deep category color (the morning summary\'s cards, solid chips)', () => {
    const deep = Object.keys(light).filter((k) => k.startsWith('--deep-'));
    expect(deep.length).toBe(9);
    const white: RGBA = [255, 255, 255, 1];
    const misses = deep.map((k) => [k, ratio(white, parse(light[k]))] as const).filter(([, r]) => r < 4.5);
    expect(misses).toEqual([]);
  });

  it('every card finish carries its text: white, or dark ink on titanium', () => {
    const finishes = Object.keys(light).filter((k) => k.startsWith('--grad-'));
    expect(finishes).toEqual(['--grad-orange', '--grad-blue', '--grad-violet', '--grad-green', '--grad-pink', '--grad-graphite', '--grad-midnight', '--grad-titanium']);
    const misses: string[] = [];
    for (const f of finishes) {
      const ink = f === '--grad-titanium' ? parse(light['--titanium-ink']) : ([255, 255, 255, 1] as RGBA);
      for (const stop of stops(light[f])) if (ratio(ink, stop) < 4.5) misses.push(`${f} stop ${stop.join(',')}: ${ratio(ink, stop).toFixed(2)}`);
      for (const veil of veils(light[f])) if (veil.slice(0, 3).some((v) => v > 0)) misses.push(`${f} has a light veil ${veil.join(',')}`);
    }
    expect(misses).toEqual([]);
  });

  it('a calculator verdict’s icon reads on its status color: dark ink on green and amber, white on red', () => {
    const ink: RGBA = [0x1c, 0x1c, 0x1e, 1];
    const white: RGBA = [255, 255, 255, 1];
    const misses: string[] = [];
    for (const [mode, t] of [
      ['light', light],
      ['dark', dark],
    ] as const) {
      for (const [k, fg] of [
        ['--status-good', ink],
        ['--status-warning', ink],
        ['--status-critical', white],
      ] as const) {
        const r = ratio(fg, parse(t[k]));
        if (r < 4.5) misses.push(`${mode} ${k}: ${r.toFixed(2)}`);
      }
    }
    expect(misses).toEqual([]);
  });

  it('finds the themes', () => {
    expect(accentIds).toEqual(['blue', 'violet', 'green', 'pink', 'graphite']);
  });
  for (const [name, t] of themes) {
    it(`${name}: text, secondary text, the accent and status colors read at 4.5:1 on the page and on cards`, () => {
      const c = (k: string) => parse(t[k]);
      const misses: string[] = [];
      const check = (fg: string, fgColor: RGBA, bg: string, bgColor: RGBA) => {
        const r = ratio(fgColor, bgColor);
        if (r < 4.5) misses.push(`${fg} on ${bg}: ${r.toFixed(2)}`);
      };
      const inks = ['--text', '--ink-2', '--text-2', '--tint', '--green', '--red', '--orange'];
      // The page where the accent's glow is brightest, and a card's lit corner (.lit: the accent at 8%).
      const glow = over(triplet(t['--accent-glow'], Number(t['--glow-alpha'])), c('--bg'));
      const lit = over([...c('--tint').slice(0, 3), 0.08] as RGBA, c('--surface'));
      // Detail pages and Browse's tiles light their card in a category's color instead, at up to 14%.
      const hueLit = Object.keys(t)
        .filter((k) => k.startsWith('--hue-'))
        .map((k) => [`a card lit in ${k}`, over([...c(k).slice(0, 3), 0.14] as RGBA, c('--surface'))] as [string, RGBA]);
      const grounds: [string, RGBA][] = [
        ['--bg', c('--bg')],
        ['--surface', c('--surface')],
        ['--control', c('--control')],
        ['the glow', glow],
        ['a lit card', lit],
        ...hueLit,
      ];
      for (const [bg, bgColor] of grounds) {
        for (const fg of inks) check(fg, c(fg), bg, bgColor);
        // A pill: the accent on its own wash. Pills sit in cards and sheets (the day summary's are on an accent-lit
        // card), never in the glow's brightest corner or on a card lit in a category's color.
        if (bg !== 'the glow' && !bg.startsWith('a card lit in')) check('--tint', c('--tint'), `a pill on ${bg}`, over(c('--tint-bg'), bgColor));
      }
      // White text on the accent's fill, and the page color on the inverted (primary) button.
      const white: RGBA = [255, 255, 255, 1];
      if (ratio(white, c('--tint-strong')) < 4.5) misses.push(`white on --tint-strong: ${ratio(white, c('--tint-strong')).toFixed(2)}`);
      // White text on the accent's gradient (the year's teaser, a card in the accent): every stop of it, and
      // nothing see-through in it lighter than black.
      const grad = resolve(t, t['--accent-grad']);
      for (const stop of stops(grad)) check('white', white, `--accent-grad stop ${stop.slice(0, 3).join(',')}`, stop);
      for (const veil of veils(grad)) if (veil.slice(0, 3).some((v) => v > 0)) misses.push(`--accent-grad has a light veil ${veil.join(',')}`);
      const glowAlpha = Number(t['--glow-alpha']);
      if (!(glowAlpha > 0 && glowAlpha <= 0.4)) misses.push(`--glow-alpha is ${t['--glow-alpha']}`);
      if (ratio(c('--bg'), c('--text')) < 4.5) misses.push('primary button');
      expect(misses).toEqual([]);
    });
  }
});
