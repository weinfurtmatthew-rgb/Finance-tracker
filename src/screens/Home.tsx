import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CountUp } from '../components/motion';
import { useAccounts, useBook } from '../hooks';
import { usePortfolio } from '../portfolioModel';
import { changeSince, netWorthOn } from '../lib/networth';
import { periodResult, periodStart } from '../lib/portfolio';
import { useNav } from '../nav';
import { useRecurringModel } from '../recurringModel';
import { useSpending } from '../spendingModel';
import { usePlanData } from '../planModel';
import { dayName, useDayModel } from '../dayModel';
import { addMonths, dayInMonth, daysInMonth, formatLongDay, formatShortDate, monthKey, monthLabel } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { budgetProgress, heldEveryBudget } from '../lib/budgets';
import { billsShown } from '../lib/spend';
import { categoryChanges, spendReadiness } from '../lib/today';
import { Dotted, Empty, Section, Sentence } from '../components/ui';
import { Glyph, IconChip, Icons } from '../components/icons';
import { TransactionEditor } from './TransactionEditor';
import { Gauge, verdictColor } from '../components/Gauge';
import { DayBars } from '../components/DayBars';
import { HeroSlides, type HeroSlide } from '../components/HeroSlides';
import { SpendLines } from '../components/SpendLines';
import { PortfolioSheet } from './Portfolio';
import { ProfileButton } from '../components/ProfileButton';
import { RecurringRow } from '../components/RecurringRow';
import { AccountEditor } from './AccountEditor';
import { ImportFlow } from '../lazy';
import { AlertCard } from './Recurring';
import { BudgetsEditor } from './BudgetsEditor';
import { CategoryDetail } from './CategoryDetail';
import { ReadinessSheet } from './Readiness';
import { DuplicatesSheet, useImportCopies } from './Duplicates';
import { RecapStories } from './Recap';
import { autoRecapYear, yearPeriod } from '../lib/recap';
import { db, setMeta } from '../db';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTodos, type Todo } from '../todoModel';
import { MorningSheet } from './Morning';

/** The automatic year in review is only considered once per app launch. */
let recapCheckedThisLaunch = false;

const whole = (c: number) => formatMoney(c, { whole: true });

/** Shows the first few; the rest are a tap away. */
function TodoList(props: { items: Todo[] }) {
  const [all, setAll] = useState(false);
  if (!props.items.length) return null;
  const shown = all ? props.items : props.items.slice(0, TODO_SHOWN);
  const hidden = props.items.length - shown.length;
  return (
    <Section title="To do">
      {shown.map((t) => (
        <div class={`row todo-row${t.later ? ' has-later' : ''}`} key={t.key}>
          {t.open ? (
            <button type="button" class="todo-main" onClick={t.open}>
              <IconChip name={t.glyph} hue={t.hue} size="sm" />
              <span class="row-main">
                <span class="row-title">{t.title}</span>
                <span class="row-subtitle">{t.sub}</span>
              </span>
              {!t.later && (
                <span class="chevron" aria-hidden="true">
                  ›
                </span>
              )}
            </button>
          ) : (
            <span class="todo-main">
              <IconChip name={t.glyph} hue={t.hue} size="sm" />
              <span class="row-main">
                <span class="row-title">{t.title}</span>
                <span class="row-subtitle wrap">{t.sub}</span>
              </span>
            </span>
          )}
          {t.later && (
            <button type="button" class="pill todo-later" onClick={t.later} aria-label={`Later: ${t.title}`}>
              Later
            </button>
          )}
        </div>
      ))}
      {hidden > 0 && (
        <button type="button" class="row todo-more" onClick={() => setAll(true)}>
          <span class="row-title link">{hidden} more</span>
        </button>
      )}
    </Section>
  );
}

const TODO_SHOWN = 3;

/** Today: how the day and month look, what to watch, and what's coming up. */
export function Home() {
  const nav = useNav();
  const accounts = useAccounts();
  const rec = useRecurringModel();
  const plan = usePlanData();
  const { months, budgets, cats } = useSpending();
  const today = rec.today;
  const month = monthKey(today);
  const monthName = monthLabel(month).split(' ')[0];
  const monthShort = monthLabel(month, { short: true }).split(' ')[0];

  const open = accounts.filter((a) => !a.archived);
  const copies = useImportCopies();
  // The year in review opens by itself once: in December (this year) or early January (last year),
  // when the app starts (never in the middle of something, like an import).
  const recapYear = autoRecapYear(today);
  // A new month: if every budget held last month, a small celebration (once).
  const celebratedMonth = useLiveQuery(async () => ((await db.meta.get('celebratedMonth'))?.value as string | undefined) ?? '', []);
  useEffect(() => {
    const prev = addMonths(month, -1);
    const spent = months.get(prev);
    if (celebratedMonth === undefined || celebratedMonth === prev || !spent || !budgets.length) return;
    const [y, m] = prev.split('-').map(Number);
    const progress = budgetProgress(budgets, spent, prev, `${prev}-${String(daysInMonth(y, m)).padStart(2, '0')}`);
    if (!heldEveryBudget(budgets, progress, new Date(`${prev}-01T00:00:00`).getTime())) return;
    void setMeta('celebratedMonth', prev);
    nav.celebrate(`${monthLabel(prev).split(' ')[0]}: under budget`, 'Every category stayed within its limit.');
  }, [celebratedMonth, months, budgets, month]);
  const recapCheck = useLiveQuery(async () => {
    if (recapYear == null) return null;
    const shown = (await db.meta.get('recapShownFor'))?.value;
    const count = await db.transactions.where('date').between(`${recapYear}-01-01`, `${recapYear}-12-31`, true, true).count();
    return { due: shown !== recapYear && count >= 30 };
  }, [recapYear]);
  useEffect(() => {
    if (recapCheck === undefined || recapCheckedThisLaunch) return;
    recapCheckedThisLaunch = true;
    if (!recapCheck?.due) return;
    void setMeta('recapShownFor', recapYear);
    nav.present((close) => <RecapStories period={yearPeriod(recapYear!, today)} onClose={close} />);
  }, [recapCheck]);

  // ---- The day in numbers (shared with the Daily Brief)
  const { facts, target, pace: p, billsPaid, checking, flow, billItems, billsDue, paycheck, catName, summary } = useDayModel();
  const readiness = useMemo(
    () => spendReadiness({ facts, target, cash: checking, billsDue, liquid: plan?.cash ?? checking, monthlySpending: plan?.monthlySpending ?? 0 }),
    [facts, target, checking, billsDue, plan],
  );
  const changes = useMemo(() => categoryChanges(facts), [facts]);
  const hot = changes.hot[0];
  const cool = changes.cool[0];

  // ---- Net worth and investments, for the figures that take turns at the top (as Net Worth and Portfolio show them).
  const book = useBook();
  const portfolio = usePortfolio();
  const lastMonthEnd = dayInMonth(`${addMonths(month, -1)}-01`, 0, 31);
  const worth = useMemo(() => ({ net: netWorthOn(book).net, change: changeSince(book, lastMonthEnd) }), [book, lastMonthEnd]);
  const invested = useMemo(() => (portfolio ? periodResult(portfolio, periodStart(portfolio, '1m', today)) : null), [portfolio, today]);
  const lines = useHeroPull(facts.curve.length > 0);

  const addAccount = () => nav.present((close) => <AccountEditor onClose={close} />);
  const importFile = () => nav.present((close) => <ImportFlow onClose={close} />);
  const editBudgets = () => nav.present((close) => <BudgetsEditor onClose={close} />);
  const addTxn = () => nav.present((close) => <TransactionEditor onClose={close} />);

  // ---- To do: everything that wants a minute of your time (todoModel.tsx).
  const todos = useTodos();

  const openCategory = (id: string) => nav.present((close) => <CategoryDetail categoryId={id} month={month} onClose={close} />);

  const header = (
    <header class="large-title">
      <div class="title-stack">
        <p class="title-date">{formatLongDay(today)}</p>
        <h1>Today</h1>
      </div>
      <div class="header-actions">
        <ProfileButton />
      </div>
    </header>
  );

  return (
    <>
      {open.length === 0 ? (
        <>
          {header}
          <Empty icon="shield" title="Welcome">
            <p>
              Everything you enter stays on this device. Nothing is sent anywhere. Start by adding an account, or import a file you downloaded from your bank.
            </p>
            <div class="button-stack">
              <button type="button" class="button primary" onClick={importFile}>
                Import a Bank File
              </button>
              <button type="button" class="button" onClick={addAccount}>
                Add an Account Manually
              </button>
            </div>
          </Empty>
        </>
      ) : (
        <>
          {/* The month in your accent: the one number with how ready you are to spend beside it, then each day so far. */}
          <section ref={lines.hero} class={`today-hero${lines.open ? ' lines-open' : ''}`} aria-label={`${monthName} at a glance`}>
            {header}
            {/* Copies throw off every number below, so this comes first. */}
            {copies.length > 0 && (
              <button type="button" class="callout warn top-callout" onClick={() => nav.present((close) => <DuplicatesSheet onClose={close} />)}>
                <strong>
                  <Glyph name="alert" /> {copies.length} transaction{copies.length === 1 ? ' was' : 's were'} imported twice
                </strong>
                <p>The same month came in from two kinds of file (like CSV and QFX). Tap to review and remove the copies.</p>
              </button>
            )}
            <div class="today-figure">
              <HeroSlides
                label="Your numbers"
                slides={
                  [
                    {
                      key: 'left',
                      name: target && p ? (p.left >= 0 ? 'Left to spend' : 'Over budget') : 'Spent this month',
                      children:
                        target && p ? (
                          <button type="button" class="left-tile fig-tile" onClick={budgets.length ? () => nav.setTab('spending') : editBudgets}>
                            <span class="card-label">{p.left >= 0 ? `Left to spend in ${monthName}` : `Over by, in ${monthName}`}</span>
                            <CountUp class={`left-value fig-value num ${p.left < 0 ? 'neg-text' : ''}`} value={Math.abs(p.left)} format={whole} />
                            <span class="left-sub fig-sub">
                              <Dotted
                                parts={[
                                  `${p.daysLeft} day${p.daysLeft === 1 ? '' : 's'} left`,
                                  p.left > 0 && (
                                    <>
                                      about <strong>{whole(p.left / p.daysLeft)} a day</strong>
                                    </>
                                  ),
                                ]}
                              />
                            </span>
                            <span class="left-foot fig-foot">
                              <span>
                                {whole(facts.spent)} of {whole(target.amount)}
                              </span>
                              <span>{target.kind === 'budget' ? 'budget' : 'usual'}</span>
                            </span>
                          </button>
                        ) : (
                          <button type="button" class="left-tile fig-tile" onClick={editBudgets}>
                            <span class="card-label">Spent in {monthName}</span>
                            <CountUp class="left-value fig-value num" value={facts.spent} format={whole} />
                            <span class="left-sub fig-sub">everyday spending so far</span>
                            <span class="pill left-cta">Set budgets</span>
                          </button>
                        ),
                    },
                    {
                      key: 'worth',
                      name: 'Net worth',
                      children: (
                        <button type="button" class="fig-tile" onClick={() => nav.setTab('accounts')}>
                          <span class="card-label">Net worth</span>
                          <CountUp class="fig-value num" value={worth.net} format={whole} />
                          <span class="fig-sub">
                            {worth.change.total >= 0 ? '▲' : '▼'} {whole(Math.abs(worth.change.total))}
                            {worth.change.pct != null && ` (${worth.change.pct >= 0 ? '+' : ''}${worth.change.pct.toFixed(1)}%)`} since{' '}
                            {formatShortDate(lastMonthEnd)}
                          </span>
                          <span class="fig-foot">
                            {open.length} account{open.length === 1 ? '' : 's'}
                          </span>
                        </button>
                      ),
                    },
                    invested &&
                      invested.endValue > 0 && {
                        key: 'invested',
                        name: 'Investments',
                        children: (
                          <button type="button" class="fig-tile" onClick={() => nav.present((close) => <PortfolioSheet onClose={close} />)}>
                            <span class="card-label">Investments</span>
                            <CountUp class="fig-value num" value={invested.endValue} format={whole} />
                            <span class="fig-sub">
                              {invested.gain >= 0 ? '▲' : '▼'} {whole(Math.abs(invested.gain))}
                              {invested.pct != null && ` (${invested.pct >= 0 ? '+' : ''}${(invested.pct * 100).toFixed(1)}%)`} this month
                            </span>
                            <span class="fig-foot">Your portfolio</span>
                          </button>
                        ),
                      },
                  ].filter(Boolean) as HeroSlide[]
                }
              />
              <button
                type="button"
                class="readiness-tile"
                aria-label={`Spend Readiness ${readiness.score} out of 10, ${readiness.verdict}. Open details.`}
                onClick={() => nav.present((close) => <ReadinessSheet readiness={readiness} onClose={close} />)}
              >
                <span class="gauge-wrap">
                  <Gauge score={readiness.score} verdict={readiness.verdict} size={96} stroke={8} live />
                  <span class="gauge-center">
                    <CountUp class="gauge-score num" value={readiness.score} format={String} />
                    <span class="gauge-of">of 10</span>
                  </span>
                </span>
                <span class="readiness-verdict small">
                  <span class="verdict-dot" style={{ background: verdictColor(readiness.verdict) }} aria-hidden="true" />
                  {readiness.verdict}
                </span>
              </button>
            </div>
            {facts.curve.length > 0 && <DayBars curve={facts.curve} days={facts.days} monthShort={monthShort} />}
            {target && p && billsPaid > 0 && (
              <button type="button" class="pace-foot" onClick={() => nav.setTab('spending')}>
                Plus {whole(billsShown(facts.spent, billsPaid))} in bills like rent: {whole(facts.spent + billsPaid)} spent in all
              </button>
            )}
            {/* Pulled down (or the grabber tapped): the month as it adds up, against last month and the budget. */}
            {facts.curve.length > 0 && (
              <>
                <div class="today-lines" id="today-lines" inert={!lines.open} aria-hidden={!lines.open}>
                  <SpendLines
                    curve={facts.curve}
                    lastCurve={facts.lastCurve}
                    days={facts.days}
                    target={target}
                    month={monthShort}
                    lastMonth={monthLabel(addMonths(month, -1), { short: true }).split(' ')[0]}
                  />
                </div>
                <button
                  type="button"
                  class="hero-grabber"
                  aria-label={lines.open ? 'Hide the spending lines' : 'Show the spending lines'}
                  aria-expanded={lines.open}
                  aria-controls="today-lines"
                  onClick={lines.toggle}
                />
              </>
            )}
          </section>

          {/* What you do most, under your thumb. */}
          <div class="quick-actions">
            <button type="button" aria-label="Add transaction" onClick={addTxn}>
              <span class="qa-icon primary">{Icons.plus()}</span>
              Add
            </button>
            <button type="button" aria-label="Import a file" onClick={importFile}>
              <span class="qa-icon">{Icons.import()}</span>
              Import
            </button>
            <button type="button" aria-label="Ask a question" onClick={() => nav.setTab('search')}>
              <span class="qa-icon">{Icons.sparkle()}</span>
              Ask
            </button>
            <button type="button" aria-label="Daily brief" onClick={() => nav.present((close) => <MorningSheet onClose={close} />)}>
              <span class="qa-icon">
                <Glyph name="sun" />
              </span>
              Brief
            </button>
          </div>

          {summary.length > 0 && (
            <section class="day-summary" aria-labelledby="day-h">
              <h2 id="day-h" class="day-summary-head">
                Your day
              </h2>
              <p class="day-summary-text">
                {summary.map((s) => (
                  <Sentence phrases={s} />
                ))}
              </p>
              {(hot || cool || billItems.length > 0) && (
                <div class="day-summary-actions">
                  {[hot, cool].map(
                    (c) =>
                      c && (
                        <button type="button" class="pill" onClick={() => openCategory(c.categoryId)}>
                          See {catName(c.categoryId)}
                        </button>
                      ),
                  )}
                  {billItems.length > 0 && (
                    <button type="button" class="pill" onClick={() => document.getElementById('bills')?.scrollIntoView({ behavior: 'smooth' })}>
                      {flow ? 'Bills before payday' : 'Bills this week'}
                    </button>
                  )}
                </div>
              )}
            </section>
          )}

          {rec.alerts.map((a) => (
            <AlertCard key={a.key} alert={a} />
          ))}

          {billItems.length > 0 && (
            <div id="bills">
              <Section
                title={
                  <>
                    <span>{flow ? 'Before payday' : 'Coming up this week'}</span>
                    <button type="button" class="link" onClick={() => nav.setTab('recurring')}>
                      All bills
                    </button>
                  </>
                }
                footer={
                  flow
                    ? `Paycheck ${dayName(flow.payday, today)}${paycheck ? ` · +${whole(Math.abs(paycheck.expected))}` : ''}. ${whole(billsDue)} due before then, ${whole(checking)} in checking${checking >= billsDue ? ': you’re covered.' : '.'}`
                    : `${whole(billsDue)} due, ${whole(checking)} in checking.`
                }
              >
                {billItems.map((i) => (
                  <RecurringRow status={i.status} today={today} date={i.date} late={i.late} category={cats.get(i.status.rec.categoryId ?? '')} />
                ))}
              </Section>
            </div>
          )}

          <TodoList items={todos} />
        </>
      )}
    </>
  );
}

/** How far a full pull goes: the height of the spending lines (their readout, chart and key). */
const LINES_H = 236;

/**
 * Today's colored top, pulled down at the top of the page, shows the spending lines: they follow your finger
 * (--lines on the top, 0 hidden to 1 showing; let go past a third and they open), and pushing it back up hides
 * them. Sideways is left to the figures that take turns, and anything else is a scroll. The grabber at its
 * bottom does the same with a tap, for a keyboard or VoiceOver.
 */
function useHeroPull(enabled: boolean) {
  // The top itself, as it comes and goes (it's not there before your first import), so the pull is set up on it
  // whenever it appears, whatever arrives first: the accounts that show it, or the spending the lines need.
  const [h, hero] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const isOpen = useRef(open);
  isOpen.current = open;

  useEffect(() => {
    if (!h || !enabled) return;
    let start: { x: number; y: number; open: boolean } | null = null;
    let pulling = false;
    let amount = 0;
    const onStart = (e: TouchEvent) => {
      start = e.touches.length === 1 && window.scrollY <= 0 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, open: isOpen.current } : null;
      pulling = false;
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.x;
      const dy = e.touches[0].clientY - start.y;
      if (!pulling) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dy) > Math.abs(dx) && (start.open ? dy < 0 : dy > 0)) {
          pulling = true;
          h.classList.add('dragging');
        } else {
          start = null;
          return;
        }
      }
      e.preventDefault();
      const raw = (start.open ? 1 : 0) + dy / LINES_H;
      // Past fully open it gives a little, as the page would.
      amount = raw > 1 ? 1 + (raw - 1) * 0.2 : Math.max(0, raw);
      h.style.setProperty('--lines', amount.toFixed(3));
    };
    const onEnd = () => {
      if (pulling && start) {
        const next = start.open ? amount > 0.65 : amount > 0.3;
        h.classList.remove('dragging');
        h.classList.toggle('lines-open', next);
        h.style.removeProperty('--lines');
        setOpen(next);
      }
      start = null;
      pulling = false;
    };
    h.addEventListener('touchstart', onStart, { passive: true });
    h.addEventListener('touchmove', onMove, { passive: false });
    h.addEventListener('touchend', onEnd);
    h.addEventListener('touchcancel', onEnd);
    return () => {
      h.removeEventListener('touchstart', onStart);
      h.removeEventListener('touchmove', onMove);
      h.removeEventListener('touchend', onEnd);
      h.removeEventListener('touchcancel', onEnd);
    };
  }, [h, enabled]);

  return { hero, open, toggle: () => setOpen((o) => !o) };
}
