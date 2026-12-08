import { useEffect, useMemo, useState } from 'preact/hooks';
import { CountUp } from '../components/motion';
import { useAccounts } from '../hooks';
import { useNav } from '../nav';
import { useRecurringModel } from '../recurringModel';
import { useSpending } from '../spendingModel';
import { usePlanData } from '../planModel';
import { dayName, useDayModel } from '../dayModel';
import { addMonths, daysInMonth, formatLongDay, monthKey, monthLabel } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { budgetProgress, heldEveryBudget } from '../lib/budgets';
import { billsShown } from '../lib/spend';
import { categoryChanges, spendReadiness } from '../lib/today';
import { Dotted, Empty, Section, Sentence } from '../components/ui';
import { Glyph, IconChip, Icons } from '../components/icons';
import { TransactionEditor } from './TransactionEditor';
import { Gauge, verdictColor } from '../components/Gauge';
import { DayBars } from '../components/DayBars';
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
          <section class="today-hero" aria-label={`${monthName} at a glance`}>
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
              {target && p ? (
                <button type="button" class="left-tile" onClick={budgets.length ? () => nav.setTab('spending') : editBudgets}>
                  <span class="card-label">{p.left >= 0 ? `Left to spend in ${monthName}` : `Over by, in ${monthName}`}</span>
                  <CountUp class={`left-value num ${p.left < 0 ? 'neg-text' : ''}`} value={Math.abs(p.left)} format={whole} />
                  <span class="left-sub">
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
                  <span class="left-foot">
                    <span>
                      {whole(facts.spent)} of {whole(target.amount)}
                    </span>
                    <span>{target.kind === 'budget' ? 'budget' : 'usual'}</span>
                  </span>
                </button>
              ) : (
                <button type="button" class="left-tile" onClick={editBudgets}>
                  <span class="card-label">Spent in {monthName}</span>
                  <CountUp class="left-value num" value={facts.spent} format={whole} />
                  <span class="left-sub">everyday spending so far</span>
                  <span class="pill left-cta">Set budgets</span>
                </button>
              )}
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
