import { describe, expect, it } from 'vitest';
import { MIN_CHOSEN, ruleSuggestions } from '../src/lib/ruleSuggestions';
import type { CategorySource, Rule, Transaction } from '../src/types';

let n = 0;
const txn = (payee: string, categoryId: string, categorySource: CategorySource | undefined, extra: Partial<Transaction> = {}): Transaction => ({
  id: `t${n++}`,
  accountId: 'a',
  date: '2026-10-01',
  amount: -450,
  description: `SQ *${payee.toUpperCase()}  OAKLAND  CA`,
  payee,
  categoryId,
  categorySource,
  notes: '',
  source: 'csv',
  createdAt: 0,
  ...extra,
});
const mine = (payee: string, categoryId: string, times: number) => Array.from({ length: times }, () => txn(payee, categoryId, 'user'));
const rule = (match: string, categoryId?: string): Rule => ({ id: match, match, categoryId, createdAt: 0 });

describe('ruleSuggestions', () => {
  it('offers a rule for a store you keep putting in one category, with what it would move', () => {
    const txns = [
      ...mine('Blue Bottle Coffee', 'dining', 3),
      txn('Blue Bottle Coffee', 'uncategorized', 'default'),
      // A different spelling the bank sends: its payee isn't the same, so history never reaches it.
      txn('Blue Bottle Cafe', 'shopping', 'keyword', { description: 'POS BLUE BOTTLE COFFEE #4' }),
      txn('Somewhere Else', 'groceries', 'keyword'),
    ];
    expect(ruleSuggestions(txns, [])).toEqual([{ match: 'blue bottle coffee', payee: 'Blue Bottle Coffee', categoryId: 'dining', chosen: 3, moves: 2 }]);
  });

  it('waits until you have chosen it a few times', () => {
    const txns = [...mine('Blue Bottle Coffee', 'dining', MIN_CHOSEN - 1), txn('Blue Bottle Coffee', 'uncategorized', 'default')];
    expect(ruleSuggestions(txns, [])).toEqual([]);
  });

  it('only counts categories you chose yourself, not the app’s or the AI’s guesses', () => {
    const guesses = (['keyword', 'history', 'bank', 'ai', 'rule'] as const).map((s) => txn('Blue Bottle Coffee', 'dining', s));
    expect(ruleSuggestions([...guesses, txn('Blue Bottle Coffee', 'uncategorized', 'default')], [])).toEqual([]);
  });

  it('has nothing to offer when no other line would change', () => {
    expect(ruleSuggestions(mine('Blue Bottle Coffee', 'dining', 5), [])).toEqual([]);
  });

  it('never undoes a choice of yours: the same store somewhere else by your hand means no suggestion', () => {
    const txns = [...mine('Target', 'shopping', 4), txn('Target', 'groceries', 'user'), txn('Target', 'uncategorized', 'default')];
    expect(ruleSuggestions(txns, [])).toEqual([]);
    // Even under another payee spelling.
    const spelled = [...mine('Target', 'shopping', 4), txn('Target Store', 'groceries', 'user', { description: 'TARGET 00123' }), txn('Target', 'uncategorized', 'default')];
    expect(ruleSuggestions(spelled, [])).toEqual([]);
  });

  it('is quiet when a rule already covers it', () => {
    const txns = [...mine('Blue Bottle Coffee', 'dining', 3), txn('Blue Bottle Coffee', 'uncategorized', 'default')];
    expect(ruleSuggestions(txns, [rule('bottle')])).toEqual([]);
    expect(ruleSuggestions(txns, [rule('netflix', 'bills')])).toHaveLength(1);
  });

  it('leaves transfers, card payments, splits and what’s owed to you alone', () => {
    const txns = [
      ...mine('Blue Bottle Coffee', 'dining', 3),
      txn('Blue Bottle Coffee', 'transfer', 'default'),
      txn('Blue Bottle Coffee', 'card-payment', 'bank'),
      txn('Blue Bottle Coffee', 'owed', 'user', { owedBy: 'Sam' }),
      txn('Blue Bottle Coffee', 'shopping', 'keyword', { splits: [{ id: 's', amount: -450, categoryId: 'shopping' }] }),
    ];
    expect(ruleSuggestions(txns, [])).toEqual([]);
  });

  it('skips names too short to match safely', () => {
    const txns = [...mine('UPS', 'shipping', 4), txn('Groups Inc', 'other', 'keyword', { description: 'GROUPS INC' })];
    expect(ruleSuggestions(txns, [])).toEqual([]);
  });

  it('puts the one that would move the most first, and caps the list', () => {
    const txns = [
      ...mine('Alpha Cafe', 'dining', 3),
      txn('Alpha Cafe', 'uncategorized', 'default'),
      ...mine('Beta Market', 'groceries', 3),
      ...Array.from({ length: 3 }, () => txn('Beta Market', 'uncategorized', 'default')),
    ];
    expect(ruleSuggestions(txns, []).map((s) => [s.match, s.moves])).toEqual([
      ['beta market', 3],
      ['alpha cafe', 1],
    ]);
    expect(ruleSuggestions(txns, [], 1)).toHaveLength(1);
  });
});
