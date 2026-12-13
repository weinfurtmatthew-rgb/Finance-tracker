import { describe, expect, it } from 'vitest';
import { IMPORT_DUE_DAYS, IMPORT_GIVE_UP_DAYS, importsDue } from '../src/lib/importDue';
import type { Account, Transaction } from '../src/types';

const DAY = 86_400_000;
const NOW = Date.parse('2026-10-20T12:00:00Z');

const acct = (id: string, type: Account['type'] = 'checking', extra: Partial<Account> = {}): Account => ({
  id,
  name: id,
  type,
  institution: '',
  openingBalance: 0,
  archived: false,
  createdAt: 0,
  ...extra,
});
const line = (accountId: string, daysAgo: number, source: Transaction['source'] = 'csv'): Transaction => ({
  id: `${accountId}-${daysAgo}-${Math.random()}`,
  accountId,
  date: '2026-10-01',
  amount: -500,
  description: 'x',
  payee: 'X',
  categoryId: 'other',
  notes: '',
  source,
  createdAt: NOW - daysAgo * DAY,
});
const lines = (accountId: string, daysAgo: number, n = 3) => Array.from({ length: n }, () => line(accountId, daysAgo));

describe('importsDue', () => {
  it('asks for an account imported regularly that has gone quiet, the longest wait first', () => {
    const due = importsDue([acct('a'), acct('b', 'credit')], [...lines('a', 12), ...lines('b', 30)], NOW);
    expect(due.map((d) => [d.account.id, d.days])).toEqual([
      ['b', 30],
      ['a', 12],
    ]);
  });

  it('leaves an account alone while its last import is recent', () => {
    expect(importsDue([acct('a')], lines('a', IMPORT_DUE_DAYS), NOW)).toEqual([]);
    expect(importsDue([acct('a')], lines('a', IMPORT_DUE_DAYS + 1), NOW)).toHaveLength(1);
  });

  it('counts the newest import, not the oldest', () => {
    expect(importsDue([acct('a')], [...lines('a', 60), line('a', 2)], NOW)).toEqual([]);
  });

  it('stops asking once an account has probably been set aside', () => {
    expect(importsDue([acct('a')], lines('a', IMPORT_GIVE_UP_DAYS), NOW)).toHaveLength(1);
    expect(importsDue([acct('a')], lines('a', IMPORT_GIVE_UP_DAYS + 1), NOW)).toEqual([]);
  });

  it('skips accounts you type into, hidden ones, other kinds of account, and one-off imports', () => {
    expect(importsDue([acct('a')], lines('a', 20).map((t) => ({ ...t, source: 'manual' as const })), NOW)).toEqual([]);
    expect(importsDue([acct('a', 'checking', { archived: true })], lines('a', 20), NOW)).toEqual([]);
    expect(importsDue([acct('a', 'brokerage')], lines('a', 20), NOW)).toEqual([]);
    expect(importsDue([acct('a', 'wallet')], lines('a', 20), NOW)).toEqual([]);
    expect(importsDue([acct('a')], lines('a', 20, 2), NOW)).toEqual([]);
    expect(importsDue([acct('a')], [], NOW)).toEqual([]);
  });
});
