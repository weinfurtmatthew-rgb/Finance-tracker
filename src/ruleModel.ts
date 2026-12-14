import { useStore } from './store';
import { ruleSuggestions, type RuleSuggestion } from './lib/ruleSuggestions';

const EMPTY: never[] = [];

/** Rules worth making, worked out once from the shared data (see lib/ruleSuggestions.ts). */
export function useRuleSuggestions(): RuleSuggestion[] {
  const s = useStore();
  const txns = s.raw.transactions ?? EMPTY;
  const rules = s.raw.rules ?? EMPTY;
  return s.derive('ruleSuggestions', [txns, rules], () => {
    // A suggestion is a nicety: if working one out fails, there's simply none (never a broken Today).
    try {
      return ruleSuggestions(txns, rules);
    } catch (e) {
      console.error(e);
      return [];
    }
  });
}
