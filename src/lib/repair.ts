/**
 * Saved transactions with a missing field. Every screen expects a description, a name, notes and a
 * category; a record without one (from an older version, an unusual file or an interrupted save) once
 * left the whole app on a blank screen. They're filled in as the data is read, so nothing else has to
 * guard against them. Records that are already whole are passed through untouched (the same objects).
 */
import type { Transaction } from '../types';
import { UNCATEGORIZED } from './categories';

const text = (v: unknown): string | undefined => (typeof v === 'string' ? v : v == null ? undefined : String(v));

function whole(t: Transaction): boolean {
  return typeof t.description === 'string' && typeof t.payee === 'string' && typeof t.notes === 'string' && typeof t.categoryId === 'string' && !!t.categoryId;
}

/** The same list when nothing is missing; otherwise a copy with the incomplete records filled in. */
export function repairTransactions(txns: Transaction[]): Transaction[] {
  if (txns.every(whole)) return txns;
  return txns.map((t) => {
    if (whole(t)) return t;
    const description = text(t.description) ?? text(t.payee) ?? '';
    return {
      ...t,
      description,
      payee: text(t.payee) ?? description,
      notes: text(t.notes) ?? '',
      categoryId: text(t.categoryId) || UNCATEGORIZED,
    };
  });
}
