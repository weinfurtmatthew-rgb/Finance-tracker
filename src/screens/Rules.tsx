import { useState } from 'preact/hooks';
import { db, newId } from '../db';
import { useCategories, useRules } from '../hooks';
import { useNav } from '../nav';
import { useRuleSuggestions } from '../ruleModel';
import { CARD_PAYMENT, OWED, TRANSFER } from '../lib/categories';
import type { Rule } from '../types';
import { Empty, Field, Row, Section, Sheet, Toggle, CategorySelect, categoryText } from '../components/ui';
import { Glyph } from '../components/icons';

/** Categories a rule made from a suggestion never moves lines into or out of (they mean something other than what a store sells). */
const SPECIAL = new Set([OWED, TRANSFER, CARD_PAYMENT]);

/** A new rule, or an existing one; `draft` starts a new one from a suggestion (see lib/ruleSuggestions.ts). */
export function RuleEditor(props: { rule?: Rule; draft?: { match: string; categoryId: string }; onClose: () => void }) {
  const nav = useNav();
  const categories = useCategories();
  const r = props.rule;
  const [match, setMatch] = useState(r?.match ?? props.draft?.match ?? '');
  const [payee, setPayee] = useState(r?.payee ?? '');
  const [categoryId, setCategoryId] = useState(r?.categoryId ?? props.draft?.categoryId ?? '');
  const [apply, setApply] = useState(true);

  const save = async () => {
    const rule: Rule = {
      id: r?.id ?? newId(),
      match: match.trim(),
      payee: payee.trim() || undefined,
      categoryId: categoryId || undefined,
      createdAt: r?.createdAt ?? Date.now(),
    };
    await db.rules.put(rule);
    let n = 0;
    if (apply) {
      const needle = rule.match.toLowerCase();
      await db.transactions
        .filter((t) => `${t.description}\n${t.payee}`.toLowerCase().includes(needle))
        .modify((t) => {
          // From a suggestion: what's split, owed to you, or a transfer stays as it is (as the suggestion counted).
          if (props.draft && (t.splits?.length || t.owedBy || SPECIAL.has(t.categoryId))) return;
          if (rule.payee) t.payee = rule.payee;
          if (rule.categoryId) {
            t.categoryId = rule.categoryId;
            t.categorySource = 'rule';
          }
          n++;
        });
    }
    nav.toast(n ? `Rule saved · ${n} transactions updated` : 'Rule saved');
    props.onClose();
  };

  const remove = async () => {
    await db.rules.delete(r!.id);
    props.onClose();
  };

  return (
    <Sheet look="plain" title={r ? 'Edit Rule' : 'New Rule'} onClose={props.onClose} onSave={save} saveDisabled={!match.trim() || (!payee.trim() && !categoryId)}>
      <Section title="When the bank description contains" footer="Not case sensitive. For example “NETFLIX” or “SHELL OIL”.">
        <Field label="Text">
          <input value={match} onInput={(e) => setMatch((e.target as HTMLInputElement).value)} autoFocus={!r} />
        </Field>
      </Section>
      <Section title="Then">
        <Field label="Rename to">
          <input value={payee} placeholder="Keep as is" onInput={(e) => setPayee((e.target as HTMLInputElement).value)} />
        </Field>
        <Field label="Category">
          <CategorySelect
            categories={[{ id: '', name: 'Keep as is', emoji: '', color: '', group: 'expense', order: -1 }, ...categories]}
            value={categoryId}
            onChange={setCategoryId}
          />
        </Field>
      </Section>
      <Section>
        <Toggle checked={apply} onChange={setApply} label="Also update existing transactions" />
      </Section>
      {r && (
        <Section>
          <button type="button" class="row danger-row" onClick={remove}>
            Delete Rule
          </button>
        </Section>
      )}
    </Sheet>
  );
}

export function RulesSheet(props: { onClose: () => void }) {
  const nav = useNav();
  const rules = useRules();
  const categories = useCategories();
  const cats = new Map(categories.map((c) => [c.id, c]));
  const suggestions = useRuleSuggestions();
  const edit = (r?: Rule) => nav.present((close) => <RuleEditor rule={r} onClose={close} />);
  return (
    <Sheet look="plain" title="Rules" onClose={props.onClose}>
      {rules.length === 0 ? (
        <Empty icon="spark" title="No rules yet">
          <p>
            A rule sets the category (or the name) for everything with certain text in it. Once you’ve put the same store in one category a few times, the app
            suggests a rule for it here and on Today.
          </p>
        </Empty>
      ) : (
        <Section footer="The most specific (longest) match wins. Rules apply to new imports.">
          {rules.map((r) => {
            const c = r.categoryId ? cats.get(r.categoryId) : undefined;
            return (
              <Row
                title={`“${r.match}”`}
                subtitle={[r.payee && `Rename to ${r.payee}`, c && categoryText(c)].filter(Boolean).join(' · ')}
                onClick={() => edit(r)}
              />
            );
          })}
        </Section>
      )}
      {suggestions.length > 0 && (
        <Section title="Suggested" footer="Stores you’ve put in one category yourself, with other lines that don’t match yet. Making the rule moves them too, and nothing you chose yourself changes.">
          {suggestions.map((s) => {
            const c = cats.get(s.categoryId);
            return (
              <Row
                title={`“${s.match}”`}
                subtitle={`${c ? categoryText(c) : s.categoryId} · you chose it ${s.chosen} times · ${s.moves} more ${s.moves === 1 ? 'line' : 'lines'} would follow`}
                onClick={() => nav.present((close) => <RuleEditor draft={{ match: s.match, categoryId: s.categoryId }} onClose={close} />)}
              />
            );
          })}
        </Section>
      )}
      <Section>
        <button type="button" class="row link-row" onClick={() => edit()}>
          <span class="row-icon">
            <Glyph name="plus" />
          </span>
          Add Rule
        </button>
      </Section>
    </Sheet>
  );
}
