import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { allTags, categoriesOf, tagKey } from '../lib/lines';
import { byId, useAccounts, useBook, useCategories, useTransactions } from '../hooks';
import { useNav } from '../nav';
import { addMonths, formatDay, monthLabel, monthKey, todayISO } from '../lib/dates';
import { matchesQuery } from '../lib/search';
import { spendTotals } from '../lib/spend';
import { useStore } from '../store';
import { ActionSheet, CategorySelect, Empty, Money } from '../components/ui';
import { TransactionRow } from '../components/TransactionRow';
import { TransactionEditor } from './TransactionEditor';
import { ImportFlow } from '../lazy';
import { Glyph, Icons } from '../components/icons';
import { formatMoney } from '../lib/money';
import { SuggestCategories } from './SuggestCategories';
import { useAi } from '../ai/client';
import { ProfileButton } from '../components/ProfileButton';
import { CardStack } from '../components/CardStack';
import { reducedMotion } from '../components/motion';
import { balanceOn } from '../lib/networth';
import { hasCard } from '../lib/cards';
import type { Transaction } from '../types';

/** What the Filters button can show. */
const KINDS = [
  [undefined, 'All'],
  ['spending', 'Spending'],
  ['income', 'Income'],
  ['review', 'Needs review'],
] as const;

/** Rows drawn at first; more load as you scroll near the end (each glass row costs layout and paint). */
const PAGE = 60;
const NONE: never[] = [];

export function Activity() {
  const nav = useNav();
  const txns = useTransactions();
  const accounts = useAccounts();
  const categories = useCategories();
  const recurring = useStore().raw.recurring ?? NONE;
  const cats = useMemo(() => byId(categories), [categories]);
  const accts = useMemo(() => byId(accounts), [accounts]);
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const f = nav.activityFilter;
  const ai = useAi();

  const group = (t: Transaction) => cats.get(t.categoryId)?.group;
  const kindOf = (t: Transaction) => (group(t) === 'income' ? 'income' : group(t) === 'expense' ? 'spending' : undefined);
  const needsReview = (t: Transaction) => t.categoryId === 'uncategorized' || t.categorySource === 'ai';

  const toReview = useMemo(() => txns.filter(needsReview).length, [txns]);

  /** Every filter but the month: the account, category, tag, kind and what's typed in the search box. */
  const narrows = (t: Transaction) =>
    (!f.accountId || t.accountId === f.accountId) &&
    (!f.categoryId || categoriesOf(t).includes(f.categoryId)) &&
    (!f.tag || !!t.tags?.some((x) => tagKey(x) === tagKey(f.tag!))) &&
    (!f.kind || kindOf(t) === f.kind || (f.kind === 'review' && needsReview(t))) &&
    matchesQuery(t, query.trim().toLowerCase());
  const filtered = useMemo(() => txns.filter((t) => (!f.month || monthKey(t.date) === f.month) && narrows(t)), [txns, f, query, cats]);
  // The month card adds up the list below (every filter but the month applies), for the month you're
  // filtered to or this month, with the same rule for "spent" as Today and Spending.
  const shownMonth = f.month ?? monthKey(todayISO());
  const monthStats = useMemo(
    () => spendTotals(f.month ? filtered : filtered.filter((t) => monthKey(t.date) === shownMonth), cats, recurring),
    [filtered, shownMonth, cats, recurring],
  );
  // Scrolling near the end of the list loads the next rows; the button stays for VoiceOver and keyboards.
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = more.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && setLimit((l) => l + PAGE), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [limit, filtered.length]);

  const total = filtered.reduce((s, t) => s + t.amount, 0);
  const groups = useMemo(() => {
    const out: { date: string; items: Transaction[] }[] = [];
    for (const t of filtered.slice(0, limit)) {
      const last = out[out.length - 1];
      if (last?.date === t.date) last.items.push(t);
      else out.push({ date: t.date, items: [t] });
    }
    return out;
  }, [filtered, limit]);

  const hasFilter = !!(f.accountId || f.categoryId || f.month || f.tag || f.kind);
  /** Something besides the month narrows the list (the card's totals follow it). */
  const narrowed = !!(f.accountId || f.categoryId || f.tag || f.kind || query.trim());
  /** A day's total, leaving out transfers between your own accounts. */
  const dayTotal = (items: Transaction[]) => {
    const counted = items.filter((t) => group(t) !== 'transfer');
    return counted.length ? counted.reduce((s, t) => s + t.amount, 0) : null;
  };
  const isCurrentMonth = shownMonth === monthKey(todayISO());
  const tags = useMemo(() => allTags(txns), [txns]);
  const setFilter = (patch: Partial<typeof f>) => nav.setActivityFilter({ ...f, ...patch });

  // The month before, up to the same day when this is the current month, for the pill under the total.
  const lastMonth = addMonths(shownMonth, -1);
  const lastStats = useMemo(() => {
    const day = Number(todayISO().slice(8, 10));
    const sameSpan = (t: Transaction) => monthKey(t.date) === lastMonth && (!isCurrentMonth || Number(t.date.slice(8, 10)) <= day);
    return spendTotals(txns.filter((t) => sameSpan(t) && narrows(t)), cats, recurring);
  }, [txns, lastMonth, isCurrentMonth, f, query, cats, recurring]);
  const change = lastStats.spent > 0 ? (monthStats.spent - lastStats.spent) / lastStats.spent : null;
  // The pill and the note under the total are always there (saying so when nothing changed), so picking a card
  // or a filter never moves the cards under your finger.
  const lastName = monthLabel(lastMonth).split(' ')[0];
  const since = isCurrentMonth ? `this point in ${lastName}` : lastName;
  const steady = change == null || Math.abs(change) < 0.005;
  const pill =
    change == null
      ? `Nothing spent ${isCurrentMonth ? `by ${since}` : `in ${lastName}`}`
      : steady
        ? `Same as ${since}`
        : `${Math.round(Math.abs(change) * 100)}% ${change > 0 ? 'more' : 'less'} than ${since}`;
  // Your cards, credit first; the one you're filtered to (if it's a card) in front.
  const cards = useMemo(() => accounts.filter((a) => hasCard(a) && !a.archived).sort((x, y) => Number(y.type === 'credit') - Number(x.type === 'credit')), [accounts]);
  const book = useBook();
  const balances = useMemo(() => new Map(cards.map((a) => [a.id, balanceOn(book, a)])), [book, cards]);
  const wallet = useWallet(cards.length);
  const kindLabel = f.kind ? KINDS.find(([k]) => k === f.kind)![1] : 'All transactions';
  const spentText = formatMoney(monthStats.spent);
  const dot = spentText.lastIndexOf('.');

  return (
    <>
      {/* The month in your accent: what went out, against the month before, and your cards under it. */}
      {/* Once the list has slid up over the colored top, a slim bar of it stays (tap it to go back to the top). */}
      <button
        type="button"
        class={`activity-bar${wallet.covered ? ' shown' : ''}`}
        aria-hidden={!wallet.covered}
        tabIndex={wallet.covered ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' })}
      >
        <strong>Activity</strong> · {monthLabel(shownMonth)}
      </button>
      <section
        ref={wallet.hero}
        class={`activity-hero month-card${wallet.fanned ? ' fanned' : ''}${wallet.loose ? ' loose' : ''}`}
        aria-label={`${monthLabel(shownMonth)} at a glance`}
        // Reached by keyboard while the list covers it (Tab on from the slim bar, say), the colored top comes back
        // into view: it's pinned, so the browser sees it on screen and wouldn't scroll to it.
        onFocusIn={(e) => {
          if (window.scrollY > 0 && !wallet.loose && (e.target as Element).matches(':focus-visible'))
            window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
        }}
      >
        <header class="large-title">
          <h1>Activity</h1>
          <div class="header-actions">
            <ProfileButton />
          </div>
        </header>
        {txns.length > 0 && (
          <>
            <div class="month-card-nav">
              <button type="button" class="round-button" aria-label="Previous month" onClick={() => setFilter({ month: addMonths(shownMonth, -1) })}>
                <Glyph name="chevronLeft" />
              </button>
              <strong>{monthLabel(shownMonth)}</strong>
              <button type="button" class="round-button" aria-label="Next month" disabled={isCurrentMonth} onClick={() => setFilter({ month: addMonths(shownMonth, 1) })}>
                <Glyph name="chevronRight" />
              </button>
            </div>
            <span class="hero-label">Spent</span>
            <span class="hero-total num month-stat">
              {dot > 0 ? (
                <>
                  {spentText.slice(0, dot)}
                  <span class="hero-cents">{spentText.slice(dot)}</span>
                </>
              ) : (
                spentText
              )}
            </span>
            <span class="hero-pill">
              {!steady && <Glyph name={change! > 0 ? 'up' : 'down'} />}
              {pill}
            </span>
            <span class="hero-line">
              <span class="month-stat num">{formatMoney(monthStats.income, { whole: true })}</span> came in · <span class="month-stat num">{monthStats.count}</span>{' '}
              transaction{monthStats.count === 1 ? '' : 's'}
            </span>
            <span class="month-card-note">
              {!narrowed ? 'Totals are for all your accounts.' : f.month ? 'Totals are for what matches your filters.' : 'Totals are for this month and your filters.'}
            </span>
            {cards.length > 0 && (
              <CardStack
                cards={cards}
                balances={balances}
                selected={f.accountId}
                fanned={wallet.fanned}
                onSelect={(id) => setFilter({ accountId: id })}
                onFold={() => wallet.setFanned(false)}
              />
            )}
          </>
        )}
      </section>

      <div class="activity-panel" ref={wallet.panel}>
        {/* Pull the panel down to fan your cards out (or tap this); push it back up to fold them away. */}
        {cards.length > 0 && txns.length > 0 && (
          <button
            type="button"
            class="panel-grabber"
            aria-label={wallet.fanned ? 'Fold the cards away' : 'Show all cards'}
            aria-expanded={wallet.fanned}
            onClick={() => {
              // From further down the page, back to the top, where the cards fan out.
              if (!wallet.fanned && window.scrollY > 0) window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
              wallet.setFanned(!wallet.fanned);
            }}
          />
        )}
        {/* What you do here most, as round buttons (Filter and Review show what they're set to). */}
        <div class="quick-actions">
          <button type="button" aria-label="Add transaction" onClick={() => nav.present((close) => <TransactionEditor accountId={f.accountId} onClose={close} />)}>
            <span class="qa-icon primary">{Icons.plus()}</span>
            Add
          </button>
          <button type="button" aria-label="Import a file" onClick={() => nav.present((close) => <ImportFlow onClose={close} />)}>
            <span class="qa-icon">{Icons.import()}</span>
            Import
          </button>
          <button type="button" class={`filter-button ${f.kind && f.kind !== 'review' ? 'on' : ''}`} aria-label={`Filters: ${kindLabel}`} onClick={() => setPicking(true)}>
            <span class="qa-icon">
              <Glyph name="sliders" />
            </span>
            {f.kind && f.kind !== 'review' ? kindLabel : 'Filter'}
          </button>
          <button
            type="button"
            class={f.kind === 'review' ? 'on' : ''}
            aria-pressed={f.kind === 'review'}
            aria-label={toReview ? `Review: ${toReview} need a look` : 'Review'}
            onClick={() => setFilter({ kind: f.kind === 'review' ? undefined : 'review' })}
          >
            <span class="qa-icon">
              <Glyph name="check" />
              {toReview > 0 && <span class="qa-badge num">{toReview > 99 ? '99+' : toReview}</span>}
            </span>
            Review
          </button>
        </div>

        {picking && (
          <ActionSheet
            title="Show"
            actions={[
              ...KINDS.map(([kind, label]) => ({
                label: kind === 'review' && toReview ? `${label} · ${toReview}` : label,
                bold: f.kind === kind,
                onClick: () => {
                  setFilter({ kind });
                  setPicking(false);
                },
              })),
              // Clearing everything (account, category, tag and month too) lives here, keeping the row short.
              ...(hasFilter
                ? [
                    {
                      label: 'Clear All Filters',
                      destructive: true,
                      onClick: () => {
                        nav.setActivityFilter({});
                        setPicking(false);
                      },
                    },
                  ]
                : []),
            ]}
            onCancel={() => setPicking(false)}
          />
        )}
        <div class="toolbar">
          <label class="search">
            {Icons.search()}
            <input type="search" placeholder="Search payee, notes, amount" value={query} onInput={(e) => setQuery((e.target as HTMLInputElement).value)} />
          </label>
          <div class="filters">
            <select class={f.accountId ? 'chip on' : 'chip'} value={f.accountId ?? ''} onChange={(e) => setFilter({ accountId: (e.target as HTMLSelectElement).value || undefined })} aria-label="Filter by account">
              <option value="">Accounts</option>
              {accounts.map((a) => (
                <option value={a.id}>{a.name}</option>
              ))}
            </select>
            <CategorySelect
              class={f.categoryId ? 'chip on' : 'chip'}
              aria-label="Filter by category"
              allowNew={false}
              categories={[{ id: '', name: 'Categories', emoji: '', color: '', group: 'expense', order: -1 }, ...categories]}
              value={f.categoryId ?? ''}
              onChange={(id) => setFilter({ categoryId: id || undefined })}
            />
            {tags.length > 0 && (
              <select class={f.tag ? 'chip on' : 'chip'} value={f.tag ?? ''} aria-label="Filter by tag" onChange={(e) => setFilter({ tag: (e.target as HTMLSelectElement).value || undefined })}>
                <option value="">Tags</option>
                {tags.map((t) => (
                  <option value={t.tag}>#{t.tag}</option>
                ))}
              </select>
            )}
            {f.month && (
              <button type="button" class="chip on" onClick={() => setFilter({ month: undefined })}>
                {monthLabel(f.month, { short: true })} ✕
              </button>
            )}
          </div>
          {f.categoryId === 'uncategorized' && filtered.length > 0 && ai.embed && (
            <button type="button" class="pill suggest-pill" onClick={() => nav.present((close) => <SuggestCategories onClose={close} />)}>
              <Glyph name="spark" /> Suggest categories for these
            </button>
          )}
          {(hasFilter || query) && filtered.length > 0 && (
            <p class="filter-summary">
              {filtered.length} transaction{filtered.length === 1 ? '' : 's'} · net <Money cents={total} colored />
            </p>
          )}
        </div>

      {txns.length === 0 ? (
        <Empty icon="receipt" title="No transactions yet">
          <p>Import a CSV or OFX file from your bank, or add one by hand with the + button.</p>
        </Empty>
      ) : filtered.length === 0 ? (
        <Empty icon="search" title="Nothing matches" />
      ) : (
        <>
          {groups.map((g, i) => (
            <>
              {/* Every month, newest first, each under its own name (the totals above are for the month you pick). */}
              {!f.month && (i === 0 ? monthKey(g.date) !== shownMonth : monthKey(groups[i - 1].date) !== monthKey(g.date)) && (
                <h2 class="month-divider">{monthLabel(monthKey(g.date))}</h2>
              )}
              <section class="section">
                <h3 class="section-title">
                  <span>{formatDay(g.date)}</span>
                  {dayTotal(g.items) != null && <Money cents={dayTotal(g.items)!} colored class="day-total" />}
                </h3>
                <div class="group">
                  {g.items.map((t) => (
                    <TransactionRow txn={t} category={cats.get(t.categoryId)} account={f.accountId ? undefined : accts.get(t.accountId)} />
                  ))}
                </div>
              </section>
            </>
          ))}
          {filtered.length > limit && (
            <button type="button" class="button wide" ref={more} onClick={() => setLimit((l) => l + PAGE)}>
              Show more ({filtered.length - limit} remaining)
            </button>
          )}
        </>
      )}
      </div>
    </>
  );
}

/** How tall the slim bar is under the status bar, once the list covers the colored top. */
const BAR_H = 44;

/**
 * Activity's top as a wallet. At the top of the page, pulling the panel below it down fans the cards out (they
 * follow your finger: --fan on the colored top, 0 stacked to 1 fanned), and pushing it back up folds them away.
 * Scrolling, the colored top stays put and dims (--covered) as the panel slides up over it, and once it's covered
 * a slim bar of it stays at the top.
 */
function useWallet(count: number) {
  const hero = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [fanned, setFanned] = useState(false);
  // Unpinned while fanned out, so cards that run past the screen scroll with the page. It only changes at the top of
  // the page, where pinned or not looks the same: folded further down, the colored top stays unpinned until you're
  // back at the top, and fanned out further down it stays pinned until you are (either way it would jump).
  const [loose, setLoose] = useState(false);
  const [covered, setCovered] = useState(false);
  const state = useRef({ fanned, covered, loose });
  state.current.fanned = fanned;
  state.current.loose = loose;
  const settle = useRef(() => {
    if (window.scrollY <= 0 && state.current.loose !== state.current.fanned) setLoose(state.current.fanned);
  }).current;
  useLayoutEffect(settle, [fanned]);

  useEffect(() => {
    const p = panel.current;
    const h = hero.current;
    if (!p || !h || !count) return;
    let start: { x: number; y: number; fanned: boolean } | null = null;
    let pulling = false;
    let fan = 0;
    let travel = 1;
    const onStart = (e: TouchEvent) => {
      // Pulled down at the top of the page. Fanned out, pushed up with its top edge on screen, wherever the page is (the
      // cards can run past the screen; scrolling to the panel then is how you reach it).
      const fannedNow = state.current.fanned;
      const can = fannedNow ? p.getBoundingClientRect().top > 0 : window.scrollY <= 0;
      start = e.touches.length === 1 && can ? { x: e.touches[0].clientX, y: e.touches[0].clientY, fanned: fannedNow } : null;
      pulling = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!pulling) {
        if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
        // Down to fan out, up (when fanned) to fold; anything else is a scroll, a swipe or a tap.
        if (Math.abs(dy) > Math.abs(dx) && (start.fanned ? dy < 0 : dy > 0 && window.scrollY <= 0)) {
          pulling = true;
          h.classList.add('dragging');
          // A full pull goes from the stack's height to its fanned-out height (which CardStack fits to the screen).
          const st = h.querySelector<HTMLElement>('.card-stack');
          const px = (name: string) => parseFloat(st?.style.getPropertyValue(name) ?? '') || 0;
          travel = Math.max(60, px('--h1') - px('--h0'));
        } else {
          start = null;
          return;
        }
      }
      e.preventDefault();
      const raw = (start.fanned ? 1 : 0) + dy / travel;
      // Past fully fanned it gives a little, as the page would.
      fan = raw > 1 ? 1 + (raw - 1) * 0.2 : Math.max(0, raw);
      h.style.setProperty('--fan', fan.toFixed(3));
    };
    const onEnd = () => {
      if (pulling && start) {
        const next = start.fanned ? fan > 0.65 : fan > 0.3;
        h.classList.remove('dragging');
        h.classList.toggle('fanned', next);
        h.style.removeProperty('--fan');
        setFanned(next);
      }
      start = null;
      pulling = false;
    };
    p.addEventListener('touchstart', onStart, { passive: true });
    p.addEventListener('touchmove', onMove, { passive: false });
    p.addEventListener('touchend', onEnd);
    p.addEventListener('touchcancel', onEnd);
    return () => {
      p.removeEventListener('touchstart', onStart);
      p.removeEventListener('touchmove', onMove);
      p.removeEventListener('touchend', onEnd);
      p.removeEventListener('touchcancel', onEnd);
    };
  }, [count]);

  // Scrolling: how much of the colored top the panel covers, and the slim bar once it all is.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      settle();
      const h = hero.current;
      if (!h) return;
      // Covered when the panel reaches the slim bar's bottom (its height includes the status bar's).
      const bar = document.querySelector<HTMLElement>('.activity-bar')?.offsetHeight || BAR_H;
      const reach = Math.max(1, h.offsetHeight - bar);
      const amount = Math.max(0, Math.min(1, window.scrollY / reach));
      h.style.setProperty('--covered', amount.toFixed(3));
      const now = amount >= 0.98;
      if (now !== state.current.covered) {
        state.current.covered = now;
        setCovered(now);
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return { hero, panel, fanned, setFanned, loose, covered };
}
