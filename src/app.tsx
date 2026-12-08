import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Suspense } from 'preact/compat';
import { useLiveQuery } from 'dexie-react-hooks';
import { resumeScreen, useQuietUpdates } from './updates';
import { db, eraseEverything, getMeta, setMeta } from './db';
import { RELEASES, unseenReleases } from './releaseNotes';
import { WhatsNewSheet } from './screens/WhatsNew';
import { NavContext, type ActivityFilter, type Nav, type Page, type Tab } from './nav';
import type { PasscodeRecord } from './lib/lock';
import { LockScreen } from './screens/Lock';
import { Home } from './screens/Home';
import { Activity } from './screens/Activity';
import { Accounts } from './screens/Accounts';
import { Recurring } from './screens/Recurring';
import { ImportFlow, PlanPage, SettingsSheet } from './lazy';
import { Investments } from './screens/Portfolio';
import { CreditPage } from './screens/Credit';
import { Onboarding } from './screens/Onboarding';
import { Browse } from './screens/Browse';
import { Spending } from './screens/Spending';
import { MoneyHealth } from './screens/MoneyHealth';
import { Search } from './screens/Search';
import { Glyph, type GlyphName } from './components/icons';
import { Ambient } from './components/Ambient';
import { IntroContext, reducedMotion } from './components/motion';
import { SheetLayerContext } from './components/ui';
import { NumberPad } from './components/NumberPad';
import { applyAccent, type Accent } from './lib/appearance';
import { Celebration } from './components/Celebration';
import { usePriceUpdates } from './priceSync';
import { MORNING_SEEN, MorningSheet } from './screens/Morning';
import { opensNow } from './lib/morning';
import { toISODate } from './lib/dates';

const TABS: { id: Tab; label: string; glyph: GlyphName }[] = [
  { id: 'home', label: 'Today', glyph: 'today' },
  { id: 'activity', label: 'Activity', glyph: 'list' },
  { id: 'browse', label: 'Browse', glyph: 'grid' },
];

/** Screens opened from Browse: Browse stays lit in the tab bar. */
const PAGES: Page[] = ['spending', 'recurring', 'accounts', 'health', 'portfolio', 'credit', 'plan'];
const isPage = (t: Tab | Page): t is Page => (PAGES as string[]).includes(t);

const PAGE_LABELS: Record<Page, string> = {
  spending: 'Spending',
  recurring: 'Bills & Subscriptions',
  accounts: 'Net Worth',
  health: 'Money Health',
  portfolio: 'Investments',
  credit: 'Credit Score',
  plan: 'Plan',
};

/** The tab or page Search goes back to, as the back button shows it. */
function backTo(t: Tab | Page): { label: string; glyph: GlyphName } {
  if (isPage(t)) return { label: PAGE_LABELS[t], glyph: 'grid' };
  const found = TABS.find((x) => x.id === t) ?? TABS[0];
  return { label: found.label, glyph: found.glyph };
}

interface SheetEntry {
  id: number;
  render: (close: () => void) => ComponentChildren;
  /** Opened from another sheet: it slides in inside that one (one sheet at a time), and its back button returns. */
  pushed?: boolean;
  /** Sliding away: still on screen for a moment, but no longer interactive. */
  closing?: boolean;
  /** Closing with the whole stack (swiped down): it goes down with the sheet instead of back to the right. */
  dismissing?: boolean;
}

/** How long a sheet takes to slide away (matches --dur-exit on .sheet-layer.closing). */
const SHEET_EXIT_MS = 340;

type ViewTransition = { finished: Promise<void>; ready: Promise<void> };
type WithViewTransitions = Document & { startViewTransition?: (update: () => Promise<void>) => ViewTransition };
/**
 * Waits for Preact to put the new screen in the page (it renders in a microtask). Not animation frames:
 * while a view transition's update runs the page isn't drawn, and a browser that holds frames back then
 * (as the spec says to) would leave the screen frozen until its transition timeout, seconds later.
 */
const rendered = () => new Promise<void>((r) => setTimeout(r, 0));

/** Scrolls to `y` once the screen is tall enough to (its content may still be arriving), for up to half a second. */
function restoreScroll(y: number) {
  let tries = 30;
  const step = () => {
    const room = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, Math.min(y, Math.max(0, room)));
    if (room < y && --tries > 0) requestAnimationFrame(step);
  };
  step();
}

export function App() {
  const lockState = useLiveQuery(async () => ({
    passcode: (await db.meta.get('passcode'))?.value as PasscodeRecord | undefined,
    autoLockMinutes: ((await db.meta.get('autoLockMinutes'))?.value as number | undefined) ?? 1,
    // First launch: the intro shows until it's finished (or there's already data, from before it existed).
    needsIntro: !(await db.meta.get('onboardedAt')) && (await db.accounts.count()) === 0,
  }));
  const [locked, setLocked] = useState<boolean | null>(null);
  // After an update's reload, back to the screen you were on.
  const [tab, setTab] = useState<Tab | Page>(() => resumeScreen<Tab | Page>(['home', 'activity', 'browse', ...PAGES]) ?? 'home');
  // The accent color you picked in Settings (null when it's the default; undefined while loading).
  const accent = useLiveQuery(async () => ((await db.meta.get('accent'))?.value as Accent | undefined) ?? null, []);
  useEffect(() => {
    if (accent !== undefined) applyAccent(accent ?? undefined);
  }, [accent]);
  // Screens already seen this visit: their numbers and charts just appear instead of building in again.
  const seen = useRef(new Set<Tab | Page>());
  useEffect(() => () => void seen.current.add(tab), [tab]);
  const intro = !seen.current.has(tab);
  // Where Search's back button returns to.
  const [beforeSearch, setBeforeSearch] = useState<Tab | Page>('home');
  // Each tab and Browse page keeps its scroll position, and Browse remembers the page you left it on.
  const scrolls = useRef(new Map<Tab | Page, number>());
  const browsePage = useRef<Page | null>(null);
  useLayoutEffect(() => restoreScroll(scrolls.current.get(tab) ?? 0), [tab]);
  // Once the page has scrolled, what goes up fades out under the status bar (.top-fade); not before.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => document.documentElement.classList.toggle('scrolled', window.scrollY > 2));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);
  const mainRef = useRef<HTMLElement>(null);
  const swipe = useRef<{ x: number; y: number; id: number; active: boolean } | null>(null);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>({});
  const [sheets, setSheets] = useState<SheetEntry[]>([]);
  // With a sheet open the screen behind shrinks back a little, like iOS. Scaling the screen would unpin
  // anything fixed inside it (Search's bar, a sheet or story the screen opened itself), so not then.
  const receded = sheets.some((s) => !s.closing) && !document.querySelector('main :is(.tabbar-wrap, .sheet-backdrop, .story)');
  const [toastMsg, setToastMsg] = useState<string>();
  const [party, setParty] = useState<{ id: number; title: string; sub?: string }>();
  const hiddenAt = useRef<number | null>(null);
  const nextId = useRef(1);

  // Lock on launch when a passcode is set.
  useEffect(() => {
    if (lockState && locked === null) setLocked(!!lockState.passcode);
  }, [lockState, locked]);

  // Auto-lock after the app has been in the background for a while.
  useEffect(() => {
    const onVis = () => {
      // Looping animations pause while the app is in the background.
      document.documentElement.classList.toggle('app-hidden', document.visibilityState === 'hidden');
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (hiddenAt.current != null && lockState?.passcode) {
        const away = Date.now() - hiddenAt.current;
        if (away >= lockState.autoLockMinutes * 60_000) setLocked(true);
        hiddenAt.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [lockState]);

  // The offline service worker; a new version waits for a moment that won't interrupt you.
  useQuietUpdates(sheets.length > 0 || locked !== false, tab);
  // Stock prices, while the app is open and unlocked (with a price key).
  usePriceUpdates(locked === false && !!lockState && !lockState.needsIntro);

  const toast = useCallback((message: string) => {
    setToastMsg(message);
    setTimeout(() => setToastMsg((m) => (m === message ? undefined : m)), 2600);
  }, []);

  const closeSheet = (id: number) => {
    setSheets((all) => all.map((x) => (x.id === id ? { ...x, closing: true } : x)));
    setTimeout(() => setSheets((all) => all.filter((x) => x.id !== id)), SHEET_EXIT_MS);
  };
  /** A sheet swiped down takes the sheets it was opened from with it. */
  const dismissAll = () => {
    setSheets((all) => all.map((x) => ({ ...x, closing: true, dismissing: true })));
    setTimeout(() => setSheets((all) => all.filter((x) => !x.dismissing)), SHEET_EXIT_MS);
  };
  const open = (render: SheetEntry['render']) => {
    const id = nextId.current++;
    setSheets((s) => [...s, { id, render, pushed: s.some((x) => !x.closing) }]);
  };

  /**
   * Moving between screens: Browse's pages push in from the right and slide back out (View Transitions, where
   * the browser has them; Reduce Motion cross-fades). Tabs switch at once with the screen's own quick fade, so
   * a tap is answered on the next frame. The tab bar and the glow stay put. The same tab again scrolls back to
   * the top.
   */
  const go = (t: Tab | Page, swipeX?: number) => {
    if (t === tab) {
      window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
      return;
    }
    if (t === 'search') setBeforeSearch(tab);
    const dir = isPage(t) && tab === 'browse' ? 'push' : isPage(tab) && t === 'browse' ? 'pop' : 'tab';
    scrolls.current.set(tab, window.scrollY);
    if (dir === 'push') scrolls.current.delete(t);
    browsePage.current = dir === 'push' ? (t as Page) : dir === 'pop' ? null : isPage(tab) ? tab : browsePage.current;
    const doc = document as WithViewTransitions;
    if (!doc.startViewTransition || dir === 'tab') return setTab(t);
    const root = document.documentElement;
    root.dataset.nav = reducedMotion() ? 'fade' : swipeX != null ? 'pop-swipe' : dir;
    if (swipeX != null) root.style.setProperty('--swipe-x', `${swipeX}px`);
    const vt = doc.startViewTransition(async () => {
      setTab(t);
      await rendered();
    });
    // A transition the browser skips (the window resized, another one started) still lands on the new screen.
    vt.ready.catch(() => {});
    vt.finished
      .catch(() => {})
      .finally(() => {
        delete root.dataset.nav;
        root.style.removeProperty('--swipe-x');
      });
  };

  // On a Browse page, a swipe from the left edge follows your finger, and going far enough goes back.
  const onEdgeDown = (e: PointerEvent) => {
    if (!isPage(tab) || e.pointerType === 'mouse' || e.clientX > 24) return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId, active: false };
  };
  const onEdgeMove = (e: PointerEvent) => {
    const sw = swipe.current;
    const main = mainRef.current;
    if (!sw || sw.id !== e.pointerId || !main) return;
    const dx = e.clientX - sw.x;
    if (!sw.active) {
      if (Math.abs(e.clientY - sw.y) > 10 && Math.abs(e.clientY - sw.y) > Math.abs(dx)) return void (swipe.current = null);
      if (dx < 8) return;
      sw.active = true;
      try {
        main.setPointerCapture(e.pointerId);
      } catch {
        // See Sheet's drag.
      }
    }
    main.style.transition = 'none';
    main.style.transform = `translateX(${Math.max(0, dx)}px)`;
  };
  const onEdgeUp = (e: PointerEvent) => {
    const sw = swipe.current;
    const main = mainRef.current;
    swipe.current = null;
    if (!sw?.active || !main) return;
    const dx = Math.max(0, e.clientX - sw.x);
    main.style.transition = '';
    main.style.transform = '';
    if (dx > window.innerWidth * 0.33) go('browse', dx);
  };

  const nav: Nav = {
    tab,
    setTab: (t) => go(t),
    present: open,
    openSettings: () => open((close) => <SettingsSheet onClose={close} />),
    showActivity: (filter) => {
      setActivityFilter(filter);
      setSheets([]);
      scrolls.current.set(tab, window.scrollY);
      scrolls.current.set('activity', 0);
      if (isPage(tab)) browsePage.current = tab;
      setTab('activity');
    },
    activityFilter,
    setActivityFilter,
    toast,
    celebrate: (title, sub) => setParty({ id: nextId.current++, title, sub }),
  };

  // The Daily Brief opens by itself the first time the app opens on a morning, or comes back to the
  // front on one (an app left open overnight). Never during the intro.
  const morningChecking = useRef(false);
  const showMorning = async () => {
    if (morningChecking.current) return;
    morningChecking.current = true;
    try {
      const now = new Date();
      const today = toISODate(now);
      const [seen, count] = await Promise.all([getMeta<string>(MORNING_SEEN), db.transactions.count()]);
      if (!opensNow({ hour: now.getHours(), today, seen, hasData: count > 0 })) return;
      await setMeta(MORNING_SEEN, today);
      nav.present((close) => <MorningSheet onClose={close} />);
    } finally {
      morningChecking.current = false;
    }
  };

  // What's new, once, after an update brings release notes you haven't seen. Someone just starting out
  // has nothing to compare with, so they're marked as seen without showing. When it shows, the morning
  // summary waits for the next open instead of piling on.
  const whatsNewChecked = useRef(false);
  const launchChecked = useRef(false);
  useEffect(() => {
    if (!lockState || locked !== false || whatsNewChecked.current) return;
    whatsNewChecked.current = true;
    void (async () => {
      const seen = await getMeta<string>('whatsNewSeen');
      launchChecked.current = true;
      if (seen !== RELEASES[0].id) {
        await setMeta('whatsNewSeen', RELEASES[0].id);
        if (!lockState.needsIntro) {
          nav.present((close) => <WhatsNewSheet releases={unseenReleases(seen)} onClose={close} />);
          return;
        }
      }
      if (!lockState.needsIntro) await showMorning();
    })();
  }, [lockState, locked]);

  // Later: back in front (or unlocked) on a new morning.
  useEffect(() => {
    if (!lockState || locked !== false || lockState.needsIntro) return;
    if (launchChecked.current) void showMorning();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && launchChecked.current) void showMorning();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [lockState, locked]);

  if (!lockState || locked === null) return <div class="splash" />;
  if (locked && lockState.passcode) {
    return (
      <>
        <Ambient tone="lock" />
        <LockScreen record={lockState.passcode} onUnlock={() => setLocked(false)} onReset={eraseEverything} />
      </>
    );
  }

  if (lockState.needsIntro) {
    return (
      <>
        <Ambient tone="home" />
        <Onboarding
          onDone={async (next) => {
            await setMeta('onboardedAt', Date.now());
            if (next === 'import') nav.present((close) => <ImportFlow onClose={close} />);
          }}
        />
      </>
    );
  }

  return (
    <NavContext.Provider value={nav}>
      <Ambient tone={tab} />
      <Ambient tone={tab} edge />
      <div class="top-fade" aria-hidden="true" />
      <main
        class={`screen${intro ? ' intro' : ''}${receded ? ' receded' : ''}${isPage(tab) ? ' page' : ''}`}
        key={tab}
        ref={mainRef}
        style={receded ? { transformOrigin: `50% ${window.scrollY + window.innerHeight / 2}px` } : undefined}
        onPointerDown={onEdgeDown}
        onPointerMove={onEdgeMove}
        onPointerUp={onEdgeUp}
        onPointerCancel={onEdgeUp}
      >
        <IntroContext.Provider value={intro}>
        {isPage(tab) && (
          <button type="button" class="back-pill" aria-label="Back to Browse" onClick={() => go('browse')}>
            <Glyph name="chevronLeft" />
          </button>
        )}
        {tab === 'home' && <Home />}
        {tab === 'activity' && <Activity />}
        {tab === 'browse' && <Browse />}
        {tab === 'search' && <Search back={{ ...backTo(beforeSearch), go: () => nav.setTab(beforeSearch) }} />}
        {tab === 'spending' && <Spending />}
        {tab === 'health' && <MoneyHealth />}
        {tab === 'recurring' && <Recurring />}
        {tab === 'accounts' && <Accounts />}
        {tab === 'portfolio' && <Investments />}
        {tab === 'credit' && <CreditPage />}
        {tab === 'plan' && (
          <Suspense fallback={null}>
            <PlanPage />
          </Suspense>
        )}
        </IntroContext.Provider>
      </main>
      {tab !== 'search' && (
        <nav class="tabbar-wrap" aria-label="Main">
          <div class="tabbar">
            {/* The selected tab is a pill with its name; the others are icons. Browse returns to the page you
                left it on, and tapped again goes back to its start. */}
            {TABS.map((t) => {
              const on = tab === t.id || (t.id === 'browse' && isPage(tab));
              const target = t.id === 'browse' && !on && browsePage.current ? browsePage.current : t.id;
              return (
                <button type="button" class={on ? 'active' : ''} aria-current={on ? 'page' : undefined} onClick={() => go(target)}>
                  <span class="tab-icon" aria-hidden="true">
                    <Glyph name={t.glyph} />
                  </span>
                  <span class="tab-label">{t.label}</span>
                </button>
              );
            })}
          </div>
          <button type="button" class="tab-search" aria-label="Search" onClick={() => go('search')}>
            <Glyph name="search" />
          </button>
        </nav>
      )}
      {sheets.map((s, i) => {
        // A sheet with another pushed over it waits behind, a little to the left.
        const covered = sheets.slice(i + 1).some((x) => !x.closing);
        const cls = ['sheet-layer', s.pushed && 'pushed', s.closing && 'closing', s.dismissing && 'dismissing', covered && 'covered'].filter(Boolean).join(' ');
        return (
          <div key={s.id} class={cls} inert={s.closing || covered}>
            <SheetLayerContext.Provider value={{ depth: s.pushed ? 1 : 0, dismissAll }}>
              <Suspense fallback={null}>{s.render(() => closeSheet(s.id))}</Suspense>
            </SheetLayerContext.Provider>
          </div>
        );
      })}
      {party && <Celebration key={party.id} title={party.title} sub={party.sub} onDone={() => setParty(undefined)} />}
      {toastMsg && (
        <div class="toast" role="status">
          {toastMsg}
        </div>
      )}
      {/* The app's own keypad, wherever a number is typed (touch screens). */}
      <NumberPad />
    </NavContext.Provider>
  );
}
