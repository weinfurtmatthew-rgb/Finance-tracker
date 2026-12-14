import { render } from 'preact';
import { App } from './app';
import { DataProvider } from './store';
import { initAi } from './ai/client';
// Inter (free, OFL), bundled so it works offline; its display cut takes over at large sizes.
import '@fontsource-variable/inter/opsz.css';
import './styles.css';
import { applySavedAccent } from './lib/appearance';
import { EmergencyScreen, Rescue } from './components/Rescue';

// Ask the browser to keep our data even when storage runs low.
// (Home Screen web apps on iOS are already exempt from Safari's 7-day storage cleanup.)
navigator.storage?.persist?.().catch(() => {});

// The accent color from last time, so the first frame isn't the wrong color.
applySavedAccent();

// One shared copy of the data for every screen (see store.tsx). If anything breaks while drawing, a screen
// that says so (with a way to save a backup) instead of a blank page.
const root = document.getElementById('app')!;
render(
  <Rescue>
    <DataProvider>
      <App />
    </DataProvider>
  </Rescue>,
  root,
);

// An error outside that (a part of the app that didn't load) gets the same screen, if after a few seconds
// nothing is on screen.
let shown = false;
const fallback = (error: unknown) => {
  if (shown) return;
  setTimeout(() => {
    if (shown || root.textContent?.trim()) return;
    shown = true;
    render(<EmergencyScreen error={error} />, root);
  }, 3000);
};
window.addEventListener('error', (e) => fallback(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => fallback(e.reason));

// Finds out whether the AI models are published, and reloads them from the cache if AI is turned on.
void initAi();
