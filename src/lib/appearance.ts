/**
 * The app's accent color: hero cards, charts, links and highlights. Ember unless you pick another. The ids
 * are the ones stored since before the colors were renamed, so a color someone picked then is kept.
 */
export const ACCENTS = [
  { id: 'orange', label: 'Ember' },
  { id: 'blue', label: 'Electric' },
  { id: 'violet', label: 'Prism' },
  { id: 'green', label: 'Sage' },
  { id: 'pink', label: 'Rose' },
  { id: 'graphite', label: 'Graphite' },
] as const;

export type Accent = (typeof ACCENTS)[number]['id'];

/** The accent when none has been picked (its colors are the stylesheet's own; the others are set by data-accent). */
export const DEFAULT_ACCENT: Accent = 'orange';

const KEY = 'accent';

/** Colors the app. Also remembered outside the database so the first frame already has the right color. */
export function applyAccent(accent: Accent | undefined) {
  const a = accent && accent !== DEFAULT_ACCENT ? accent : '';
  if (a) document.documentElement.dataset.accent = a;
  else delete document.documentElement.dataset.accent;
  try {
    if (a) localStorage.setItem(KEY, a);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage can be unavailable (private browsing); the database setting still applies once loaded.
  }
}

/** Before the first render: the accent remembered from last time. */
export function applySavedAccent() {
  try {
    const a = localStorage.getItem(KEY);
    if (a) document.documentElement.dataset.accent = a;
  } catch {
    // See above.
  }
}

/** A pay-what-you-want link for people who'd like to chip in (set VITE_SUPPORT_URL when building; empty hides it). */
export const SUPPORT_URL: string = (import.meta.env.VITE_SUPPORT_URL as string | undefined) ?? '';
