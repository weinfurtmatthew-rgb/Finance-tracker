/**
 * Which accounts have gone quiet: everything in the app comes from files you import, so an account you
 * used to import every so often and haven't lately is the one whose numbers are out of date.
 */
import type { Account, Transaction } from '../types';

const DAY = 86_400_000;

/** An account that was imported regularly is due for another import after this many days. */
export const IMPORT_DUE_DAYS = 10;
/** After this long without one it's more likely set aside than forgotten, so it stops asking. */
export const IMPORT_GIVE_UP_DAYS = 90;
/** An account needs at least this many imported lines to count as one you import regularly. */
const MIN_IMPORTED = 3;

const TYPES = new Set<Account['type']>(['checking', 'savings', 'credit']);

export interface ImportDue {
  account: Account;
  /** When its last import was, in ms. */
  lastImportAt: number;
  /** Days since then. */
  days: number;
}

/** Accounts due for an import, the longest waiting first. `now` is in ms. */
export function importsDue(accounts: Account[], txns: Transaction[], now: number): ImportDue[] {
  const last = new Map<string, { at: number; count: number }>();
  for (const t of txns) {
    if (t.source === 'manual') continue;
    const seen = last.get(t.accountId);
    if (seen) {
      seen.count++;
      if (t.createdAt > seen.at) seen.at = t.createdAt;
    } else last.set(t.accountId, { at: t.createdAt, count: 1 });
  }
  const due: ImportDue[] = [];
  for (const account of accounts) {
    if (account.archived || !TYPES.has(account.type)) continue;
    const seen = last.get(account.id);
    if (!seen || seen.count < MIN_IMPORTED) continue;
    const days = Math.floor((now - seen.at) / DAY);
    if (days > IMPORT_DUE_DAYS && days <= IMPORT_GIVE_UP_DAYS) due.push({ account, lastImportAt: seen.at, days });
  }
  return due.sort((a, b) => b.days - a.days);
}
