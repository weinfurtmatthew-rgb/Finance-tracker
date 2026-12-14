import { describe, expect, it } from 'vitest';
import { repairTransactions } from '../src/lib/repair';
import { payeeKey } from '../src/lib/categorize';
import { ruleSuggestions } from '../src/lib/ruleSuggestions';
import type { Transaction } from '../src/types';

const line = (patch: Partial<Record<keyof Transaction, unknown>> = {}): Transaction =>
  ({ id: 'x', accountId: 'a', date: '2026-09-20', amount: -500, description: 'COFFEE SHOP', payee: 'Coffee Shop', categoryId: 'dining', notes: '', source: 'csv', createdAt: 0, ...patch }) as Transaction;

describe('repairTransactions', () => {
  it('passes whole records through untouched, as the same list', () => {
    const list = [line(), line({ id: 'y' })];
    expect(repairTransactions(list)).toBe(list);
  });

  it('fills in a missing name, description, notes or category from what is there', () => {
    const [a, b, c, d] = repairTransactions([line({ payee: undefined }), line({ description: undefined }), line({ payee: null, description: null }), line({ notes: undefined, categoryId: undefined })]);
    expect([a.description, a.payee]).toEqual(['COFFEE SHOP', 'COFFEE SHOP']);
    expect([b.description, b.payee]).toEqual(['Coffee Shop', 'Coffee Shop']);
    expect([c.description, c.payee]).toEqual(['', '']);
    expect([d.notes, d.categoryId]).toEqual(['', 'uncategorized']);
  });

  it('keeps the whole ones in a list with a broken one as the same objects', () => {
    const ok = line();
    const out = repairTransactions([ok, line({ id: 'b', payee: undefined })]);
    expect(out[0]).toBe(ok);
  });
});

describe('a missing name never throws', () => {
  it('payeeKey', () => {
    expect(payeeKey(undefined)).toBe('');
    expect(payeeKey(null)).toBe('');
  });

  it('rule suggestions', () => {
    const user = (patch: object) => line({ categorySource: 'user', ...patch });
    expect(() => ruleSuggestions([user({ payee: undefined }), user({ payee: null }), user({ description: undefined }), user({})], [])).not.toThrow();
  });
});
