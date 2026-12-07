import { useEffect, useMemo, useState } from 'preact/hooks';
import { CountUp } from '../components/motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { useBook, useGoals, useTransactions } from '../hooks';
import { db, setMeta } from '../db';
import { useNav } from '../nav';
import { useRecurringModel } from '../recurringModel';
import type { Account, AccountType } from '../types';
import { isLiability } from '../lib/balances';
import { addMonths, dayInMonth, formatDate, formatShortDate, monthKey, monthLabel } from '../lib/dates';
import { apyLabel, cdStage } from '../lib/cd';
import { iraRoom, isIra, taxYearsFor } from '../lib/ira';
import { is401k, k401Totals } from '../lib/k401';
import { utilization } from '../lib/credit';
import { hasCard } from '../lib/cards';
import { PaymentCard } from '../components/PaymentCard';
import { useBirthYear, usePay } from '../retirementModel';
import { formatMoney } from '../lib/money';
import { nextOnSchedule, occurrences } from '../lib/recurring';
import {
  balanceOn, changeSince, contributedAfter, goalProgress, historyDates, isValued, netWorthHistory, staleValued, type GoalProgress, type Range,
} from '../lib/networth';
import { Empty, Money, Row, Section, Segmented } from '../components/ui';
import { LineChart } from '../components/charts';
import { Glyph, Icons, type GlyphName } from '../components/icons';
import { AccountEditor } from './AccountEditor';
import { AccountDetail } from './AccountDetail';
import { ImportFlow } from '../lazy';
import { UpdateValues } from './UpdateValues';
import { holdingsSummary } from './Holdings';
import { GoalEditor } from './GoalEditor';

/** How a retirement account is described in its row. */
const RETIREMENT_KIND: Partial<Record<AccountType, string>> = { 'roth-ira': 'Roth', ira: 'Traditional', '401k': '401(k)', 'roth-401k': 'Roth 401(k)' };

/** Accounts that aren't cards, as rows (checking and credit cards are in Cards). */
const GROUPS: { title: string; types: AccountType[]; icon: GlyphName }[] = [
  { title: 'Cash', types: ['savings', 'cash', 'wallet'], icon: 'bank' },
  { title: 'Investments', types: ['brokerage', 'cd'], icon: 'trend' },
  { title: 'Retirement', types: ['roth-ira', 'ira', '401k', 'roth-401k'], icon: 'sun' },
  { title: 'Vehicles', types: ['vehicle'], icon: 'car' },
  { title: 'Loans', types: ['loan'], icon: 'receipt' },
  { title: 'Other', types: ['other'], icon: 'box' },
];

/** Your cards in a row you swipe, with a dot for each. */
function PayCards(props: { accounts: Account[]; balances: Map<string, number>; onOpen: (a: Account) => void }) {
  const [at, setAt] = useState(0);
  const onScroll = (e: Event) => {
    const row = e.currentTarget as HTMLElement;
    const first = row.firstElementChild as HTMLElement | null;
    if (first) setAt(Math.round(row.scrollLeft / (first.offsetWidth + 12)));
  };
  return (
    <>
      <div class="pay-cards scroll-x" onScroll={onScroll}>
        {props.accounts.map((a) => (
          <PaymentCard account={a} balance={props.balances.get(a.id) ?? 0} onClick={() => props.onOpen(a)} />
        ))}
      </div>
      {props.accounts.length > 1 && (
        <div class="pay-dots" aria-hidden="true">
          {props.accounts.map((a, i) => (
            <i key={a.id} class={i === at ? 'on' : ''} />
          ))}
        </div>
      )}
    </>
  );
}

const pctText = (p: number | null) => (p == null ? '' : ` (${p >= 0 ? '+' : ''}${p.toFixed(1)}%)`);

function GoalRow(props: { p: GoalProgress; onClick: () => void }) {
  const { p } = props;
  const g = p.goal;
  const lines: string[] = [];
  if (p.done) lines.push('Goal reached!');
  else {
    lines.push(`${formatMoney(p.remaining, { whole: true })} to go`);
    if (p.projectedDate) lines.push(`At your recent pace of ${formatMoney(p.pace, { whole: true })}/mo you’ll get there around ${monthLabel(monthKey(p.projectedDate))}.`);
    else lines.push('The linked account hasn’t grown over the last 3 months.');
    if (g.targetDate) {
      if (p.neededMonthly != null) {
        const per = p.neededPerPaycheck != null ? ` or ${formatMoney(p.neededPerPaycheck, { whole: true })} per paycheck (${p.paychecksLeft} left)` : '';
        lines.push(`${p.onTrack ? '✓ On track' : 'Behind'} for ${formatShortDate(g.targetDate)}: save ${formatMoney(p.neededMonthly, { whole: true })}/mo${per}.`);
      } else lines.push(`Target date ${formatShortDate(g.targetDate)} has passed.`);
    }
  }
  return (
    <button type="button" class="goal-row" onClick={props.onClick}>
      <span class="meter-head">
        <span>
          <span aria-hidden="true">{g.emoji}</span> {g.name}
        </span>
        <span class="muted">
          {formatMoney(p.saved, { whole: true })} of {formatMoney(g.target, { whole: true })}
        </span>
      </span>
      <span
        class={`goal-track ${p.done ? 'done' : ''}`}
        role="meter"
        aria-valuemin={0}
        aria-valuemax={g.target / 100}
        aria-valuenow={p.saved / 100}
        aria-label={`${g.name}: ${Math.round(p.ratio * 100)}%`}
      >
        <span class="goal-fill" style={{ width: `${Math.max(1, p.ratio * 100)}%` }} />
      </span>
      {lines.map((l) => (
        <span class="goal-sub">{l}</span>
      ))}
    </button>
  );
}

export function Accounts() {
  const nav = useNav();
  const book = useBook();
  const txns = useTransactions();
  const goals = useGoals();
  const rec = useRecurringModel();
  const today = rec.today;
  const [range, setRange] = useState<Range>('1y');
  const birthYear = useBirthYear();
  const pay = usePay();
  const [view, setView] = useState<'net' | 'split'>('net');

  const accounts = book.accounts;
  const open = accounts.filter((a) => !a.archived);
  // Credit cards first, then checking accounts' debit cards.
  const cardAccounts = open.filter(hasCard).sort((x, y) => Number(y.type === 'credit') - Number(x.type === 'credit'));
  const hidden = accounts.filter((a) => a.archived);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of txns) m.set(t.accountId, (m.get(t.accountId) ?? 0) + 1);
    return m;
  }, [txns]);
  const balances = useMemo(() => new Map(accounts.map((a) => [a.id, balanceOn(book, a)])), [book, accounts]);
  const net = open.reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
  const lastMonthEnd = dayInMonth(`${addMonths(monthKey(today), -1)}-01`, 0, 31);
  const change = useMemo(() => changeSince(book, lastMonthEnd), [book, lastMonthEnd]);
  const dates = useMemo(() => historyDates(book, today, range), [book, today, range]);
  const history = useMemo(() => netWorthHistory(book, dates), [book, dates]);
  const labels = dates.map((d, i) => (i === dates.length - 1 ? 'Today' : monthLabel(monthKey(d), { short: true })));
  const stale = staleValued(book, today);

  // Paydays (from the paycheck tracked under Bills & Subscriptions) for "per paycheck" goal amounts.
  const paydays = useMemo(() => {
    const income = rec.statuses.find((s) => s.rec.kind === 'income' && s.rec.status === 'active');
    const until = goals.reduce((m, g) => (g.targetDate && g.targetDate > m ? g.targetDate : m), today);
    if (!income || until === today) return [];
    let first = income.nextDue;
    while (first < today) first = nextOnSchedule(first, income.schedule);
    return occurrences(first, until, income.schedule, 500);
  }, [rec.statuses, goals, today]);
  const progress = useMemo(() => goals.map((g) => goalProgress(book, g, today, paydays)), [goals, book, today, paydays]);
  // A goal reached gets a small celebration, once. (Undefined while loading, [] when there's none yet.)
  const celebrated = useLiveQuery(async () => ((await db.meta.get('celebratedGoals'))?.value as string[] | undefined) ?? [], []);
  useEffect(() => {
    if (!celebrated) return;
    const done = progress.find((p) => p.done && !celebrated.includes(p.goal.id));
    if (!done) return;
    void setMeta('celebratedGoals', [...celebrated, done.goal.id]);
    nav.celebrate(`${done.goal.emoji} ${done.goal.name}: goal reached`, `You saved ${formatMoney(done.goal.target, { whole: true })}.`);
  }, [progress, celebrated]);

  const edit = (account?: Account) => nav.present((close) => <AccountEditor account={account} onClose={close} />);
  const editGoal = (goal?: GoalProgress['goal']) => nav.present((close) => <GoalEditor goal={goal} onClose={close} />);
  // Under Retirement: IRA contributions against the year's limit, and your 401(k) at the rate you put in.
  const k401 = k401Totals(open, pay, Number(today.slice(0, 4)), birthYear);
  const retirementFooter = [
    ...(open.some(isIra)
      ? taxYearsFor(today).map((y) => {
          const r = iraRoom(y, txns, birthYear);
          return `${y} IRA contributions: ${formatMoney(r.contributed, { whole: true })} of ${formatMoney(r.limit, { whole: true })}`;
        })
      : []),
    k401 && `${today.slice(0, 4)} 401(k): ${formatMoney(k401.yours, { whole: true })} of ${formatMoney(k401.limit.limit, { whole: true })} at your rate`,
  ]
    .filter(Boolean)
    .join(' · ');
  // Under Cards: how much of your limits you're using (credit cards with a limit entered).
  const cards = utilization(open, book);
  const cardsFooter =
    cards.use != null ? `Using ${Math.round(cards.use * 100)}% of your ${formatMoney(cards.limit, { whole: true })} in card limits` : undefined;
  const row = (a: Account) => {
    const b = balances.get(a.id) ?? 0;
    const valued = isValued(a);
    const lastVal = book.values.get(a.id)?.at(-1);
    const stage = a.type === 'cd' ? cdStage(a, today) : null;
    // An IRA: what's gone in since you last entered its value.
    const since = isIra(a) && lastVal ? contributedAfter(book, a.id, lastVal.date) : 0;
    // Holdings: valued from their prices.
    const hs = book.holdings.get(a.id);
    return (
      <Row
        title={a.name}
        subtitle={
          stage
            ? [apyLabel(a.apy), stage === 'matured' ? `matured ${formatDate(a.maturesOn!)}` : `matures ${formatDate(a.maturesOn!)}`].filter(Boolean).join(' · ')
            : isIra(a) || is401k(a)
              ? (hs
                  ? [RETIREMENT_KIND[a.type], holdingsSummary(hs)]
                  : [
                      RETIREMENT_KIND[a.type],
                      lastVal ? `updated ${formatShortDate(lastVal.date)}` : 'value not set',
                      since > 0 && `+${formatMoney(since, { whole: true })} since`,
                    ]
                )
                  .filter(Boolean)
                  .join(' · ')
              : hs
                ? holdingsSummary(hs)
                : valued
                  ? lastVal
                    ? `Value updated ${formatShortDate(lastVal.date)}`
                    : 'Value not set yet'
                  : [a.institution, a.last4 && `•••• ${a.last4}`, `${counts.get(a.id) ?? 0} transactions`, a.checkedOn && `✓ ${formatShortDate(a.checkedOn)}`]
                      .filter(Boolean)
                      .join(' · ')
        }
        detail={<Money cents={isLiability(a) ? -b : b} />}
        onClick={() => nav.present((close) => <AccountDetail account={a} onClose={close} />)}
      />
    );
  };

  return (
    <>
      <header class="large-title">
        <h1>Net Worth</h1>
        <div class="header-actions">
          <button type="button" class="icon-button" aria-label="Import a file" onClick={() => nav.present((close) => <ImportFlow onClose={close} />)}>
            {Icons.import()}
          </button>
          <button type="button" class="icon-button" aria-label="Add account" onClick={() => edit()}>
            {Icons.plus()}
          </button>
        </div>
      </header>
      {open.length === 0 ? (
        <Empty icon="bank" title="No accounts yet">
          <p>Add your checking, credit cards, investments and vehicles to see your net worth.</p>
          <button type="button" class="button primary" onClick={() => edit()}>
            Add Account
          </button>
        </Empty>
      ) : (
        <>
          <div class="hero">
            <CountUp class="money hero-value" value={net} format={(c) => formatMoney(c)} />
            <span class={`change-line ${change.total > 0 ? 'pos-text' : change.total < 0 ? 'neg-text' : ''}`}>
              {change.total >= 0 ? '▲' : '▼'} {formatMoney(Math.abs(change.total), { whole: true })}
              {pctText(change.pct)} since {formatShortDate(lastMonthEnd)}
            </span>
          </div>

          {stale.length > 0 && (
            <button type="button" class="callout warn" onClick={() => nav.present((close) => <UpdateValues onClose={close} />)}>
              <strong>Update {stale.length === 1 ? stale[0].name : `${stale.length} values`}</strong>
              <p>Investment and vehicle values are over a month old (or not set). Tap to enter today’s values.</p>
            </button>
          )}

          <div class="chart-controls">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'net', label: 'Net worth' },
                { value: 'split', label: 'Assets/debts' },
              ]}
            />
            <Segmented
              value={range}
              onChange={setRange}
              options={[
                { value: '6m', label: '6M' },
                { value: '1y', label: '1Y' },
                { value: 'all', label: 'All' },
              ]}
            />
          </div>
          {view === 'net' ? (
            <LineChart title="Net worth over time" dates={dates} labels={labels} series={[{ name: 'Net worth', color: 'var(--chart-1)', values: history.map((h) => h.net) }]} />
          ) : (
            <LineChart
              title="Assets and debts over time"
              dates={dates}
              labels={labels}
              series={[
                { name: 'Assets', color: 'var(--chart-1)', values: history.map((h) => h.assets) },
                { name: 'Debts', color: 'var(--chart-2)', values: history.map((h) => h.debts) },
              ]}
            />
          )}
          {open.some((a) => isValued(a) && !book.holdings.has(a.id)) && (
            <p class="section-footer">Investment and vehicle values before your first update are shown at that first value.</p>
          )}

          {cardAccounts.length > 0 && (
            <section class="section cards-section">
              <h3 class="section-title">
                <span>
                  <Glyph name="card" /> Cards
                </span>
                <span class="section-count">{cardAccounts.length}</span>
              </h3>
              <PayCards accounts={cardAccounts} balances={balances} onOpen={(a) => nav.present((close) => <AccountDetail account={a} onClose={close} />)} />
              {cardsFooter && <p class="section-footer">{cardsFooter}</p>}
            </section>
          )}

          {change.accounts.length > 0 && (
            <Section title={`Change since ${formatShortDate(lastMonthEnd)}`}>
              {change.accounts.slice(0, 6).map((c) => (
                <Row
                  title={c.account.name}
                  subtitle={`${formatMoney(isLiability(c.account) ? -c.from : c.from, { whole: true })} → ${formatMoney(isLiability(c.account) ? -c.to : c.to, { whole: true })}${isLiability(c.account) ? ' owed' : ''}`}
                  detail={
                    <span class={c.change > 0 ? 'pos-text' : ''}>
                      {c.change > 0 ? '+' : '−'}
                      {formatMoney(Math.abs(c.change), { whole: true })}
                    </span>
                  }
                  chevron={false}
                />
              ))}
            </Section>
          )}

          <Section
            title={
              <>
                <span>Goals</span>
                <button type="button" class="link" onClick={() => editGoal()}>
                  Add
                </button>
              </>
            }
          >
            {progress.length === 0 ? (
              <button type="button" class="row link-row" onClick={() => editGoal()}>
                Add a savings goal
              </button>
            ) : (
              progress.map((p) => <GoalRow p={p} onClick={() => editGoal(p.goal)} />)
            )}
          </Section>

          {GROUPS.map((g) => {
            const items = open.filter((a) => g.types.includes(a.type));
            if (!items.length) return null;
            const total = items.reduce((s, a) => s + (balances.get(a.id) ?? 0), 0);
            const owed = g.types.includes('credit') || g.types.includes('loan');
            return (
              <Section
                title={
                  <>
                    <span>
                      <Glyph name={g.icon} /> {g.title}
                    </span>
                    <Money cents={owed ? -total : total} />
                  </>
                }
                footer={g.title === 'Retirement' ? retirementFooter : undefined}
              >
                {items.map(row)}
              </Section>
            );
          })}
          {open.some((a) => isValued(a) && !book.holdings.has(a.id)) && (
            <Section>
              <button type="button" class="row link-row" onClick={() => nav.present((close) => <UpdateValues onClose={close} />)}>
                Update Investment &amp; Vehicle Values
              </button>
            </Section>
          )}
          <p class="section-footer center">Credit cards and loans show the amount you owe.</p>
        </>
      )}
      {hidden.length > 0 && <Section title="Hidden">{hidden.map(row)}</Section>}
    </>
  );
}
