/**
 * The day in numbers, shared by Today and the Daily Brief: the month's spending against its pace, the
 * bills before the next paycheck and what checking holds for them, and the few sentences that sum it up.
 */
import { useMemo } from 'preact/hooks';
import { useAccounts, useTransactions } from './hooks';
import { useRecurringModel } from './recurringModel';
import { useSpending } from './spendingModel';
import { addDays, diffDays, formatShortDate, monthKey, monthLabel } from './lib/dates';
import { budgetProgress } from './lib/budgets';
import { accountBalance } from './lib/balances';
import { isOutflow } from './lib/recurring';
import { isBillCategory } from './lib/spend';
import { pace, paceTarget, todayFacts, todaySummary } from './lib/today';

/** "Friday" within the week, else "Oct 24". */
export const dayName = (date: string, today: string) => {
  if (diffDays(today, date) < 7) {
    const [y, m, d] = date.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long' });
  }
  return formatShortDate(date);
};

export function useDayModel() {
  const accounts = useAccounts();
  const txns = useTransactions();
  const rec = useRecurringModel();
  const { months, budgets, cats } = useSpending();
  const today = rec.today;
  const month = monthKey(today);
  const monthName = monthLabel(month).split(' ')[0];

  const facts = useMemo(() => todayFacts(txns, cats, rec.recurring, today), [txns, cats, rec.recurring, today]);
  const budgetTotal = useMemo(
    () =>
      budgetProgress(budgets, months.get(month), month, today)
        .filter((b) => !isBillCategory(b.categoryId))
        .reduce((s, b) => s + b.limit, 0),
    [budgets, months, month, today],
  );
  const target = paceTarget(facts, budgetTotal);
  // Bills paid so far this month: Spending's total is everyday + bills.
  const billsPaid = Math.max(0, months.get(month)?.bills ?? 0);
  const p = target ? pace(facts, target) : null;
  const checking = useMemo(
    () => accounts.filter((a) => !a.archived && (a.type === 'checking' || a.type === 'cash')).reduce((s, a) => s + accountBalance(a, txns), 0),
    [accounts, txns],
  );
  // Bills before the next paycheck, or in the next week when no paycheck is tracked.
  const flow = rec.cashFlow;
  const billItems = flow ? flow.items : rec.upcomingItems.filter((i) => isOutflow(i.status.rec) && i.date <= addDays(today, 7));
  const billsDue = billItems.reduce((s, i) => s + Math.abs(i.amount), 0);
  const paycheck = flow ? rec.statuses.find((s) => s.rec.kind === 'income' && s.rec.status === 'active') : undefined;
  const catName = (id: string) => cats.get(id)?.name ?? 'Other';
  const summary = todaySummary({
    facts,
    target,
    monthName,
    categoryName: catName,
    bills: { count: billItems.length, total: billsDue, payday: flow ? { label: dayName(flow.payday, today) } : undefined, covered: checking >= billsDue },
  });
  return { today, month, monthName, facts, target, pace: p, billsPaid, checking, flow, billItems, billsDue, paycheck, catName, summary };
}
