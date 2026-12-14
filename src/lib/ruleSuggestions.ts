/**
 * Rules worth making. Once you've put a store in the same category yourself a few times, new imports from
 * that exact payee already follow (lib/categorize.ts, payeeHistory). A rule goes further: it matches part of
 * the bank's description, so it also catches the lines that history misses (a different spelling of the
 * store, lines imported before you chose) and it shows up under Rules where you can change it.
 *
 * A suggestion is made only when it would help now (some other lines would move) and never when it would
 * undo a choice of yours (you've put the same store somewhere else yourself).
 */
import type { Rule, Transaction } from '../types';
import { CARD_PAYMENT, OWED, TRANSFER, UNCATEGORIZED } from './categories';
import { findRule, isTrusted, payeeKey } from './categorize';

/** Times you must have chosen the category yourself before it's offered. */
export const MIN_CHOSEN = 3;
/** Names shorter than this match too much (a rule on "ups" would catch "groups"). */
const MIN_MATCH = 4;

/** Categories that mean something other than what a store sells: a rule never moves lines into or out of them. */
const SPECIAL = new Set([OWED, TRANSFER, CARD_PAYMENT]);

export interface RuleSuggestion {
  /** Text the rule looks for in a description or payee (lower case). */
  match: string;
  /** The store, as it shows in your transactions. */
  payee: string;
  categoryId: string;
  /** Lines you put in that category yourself. */
  chosen: number;
  /** Other lines the rule would move into it. */
  moves: number;
}

const textOf = (t: Transaction) => `${t.description ?? ''}\n${t.payee ?? ''}`.toLowerCase();
const plain = (t: Transaction) => !t.splits?.length && !t.owedBy;

/** The best rules to offer, the ones that would move the most lines first. */
export function ruleSuggestions(txns: Transaction[], rules: Rule[], limit = 5): RuleSuggestion[] {
  // Your own choices, by store.
  const byStore = new Map<string, Transaction[]>();
  for (const t of txns) {
    if (t.categorySource !== 'user' || t.categoryId === UNCATEGORIZED || SPECIAL.has(t.categoryId) || !plain(t)) continue;
    const key = payeeKey(t.payee);
    if (key.length < MIN_MATCH) continue;
    const list = byStore.get(key);
    if (list) list.push(t);
    else byStore.set(key, [t]);
  }
  let texts: string[] | undefined;
  const out: RuleSuggestion[] = [];
  for (const [key, mine] of byStore) {
    if (mine.length < MIN_CHOSEN) continue;
    const counts = new Map<string, number>();
    for (const t of mine) counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1);
    const [categoryId, chosen] = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (chosen < MIN_CHOSEN || findRule(rules, mine[0].description, mine[0].payee)) continue;
    texts ??= txns.map(textOf);
    let conflict = false;
    let moves = 0;
    for (let i = 0; i < txns.length && !conflict; i++) {
      const t = txns[i];
      if (t.categoryId === categoryId || SPECIAL.has(t.categoryId) || !plain(t) || !texts[i].includes(key)) continue;
      // Somewhere else by your own choice: a rule would undo it.
      if (isTrusted(t)) conflict = true;
      else moves++;
    }
    if (conflict || moves === 0) continue;
    out.push({ match: key, payee: mine[0].payee, categoryId, chosen, moves });
  }
  return out.sort((a, b) => b.moves - a.moves || b.chosen - a.chosen || (a.match < b.match ? -1 : 1)).slice(0, limit);
}
