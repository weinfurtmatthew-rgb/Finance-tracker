import type { Account, Category, Transaction } from '../types';
import { Glyph } from './icons';
import { useNav } from '../nav';
import { CategoryIcon, Money } from './ui';
import { TransactionEditor } from '../screens/TransactionEditor';
import { useChargeNames } from '../recurringModel';

export function TransactionRow(props: { txn: Transaction; category?: Category; account?: Account; showDate?: boolean }) {
  const nav = useNav();
  const { txn } = props;
  const transfer = props.category?.group === 'transfer';
  // An Apple charge for a subscription you named shows that name (see Recurring.showName).
  const shownAs = useChargeNames().get(txn.id);
  return (
    <button type="button" class="row txn-row" onClick={() => nav.present((close) => <TransactionEditor txn={txn} onClose={close} />)}>
      <CategoryIcon category={props.category} />
      {/* Two lines, each its own row: a long payee only gives way to its amount, and the account to the category. */}
      <span class="row-main">
        <span class="txn-line">
          <span class="row-title">{shownAs ?? (txn.payee || txn.description)}</span>
          <span class={`row-detail ${transfer ? 'muted' : ''}`}>
            <Money cents={txn.amount} colored />
          </span>
        </span>
        <span class="txn-line">
          <span class="row-subtitle">
            {txn.categorySource === 'ai' && (
              <span class="ai-mark" title="Categorized by on-device AI, not reviewed yet">
                <Glyph name="spark" />{' '}
              </span>
            )}
            {txn.splits?.length ? `Split · ${txn.splits.length} parts` : txn.owedBy ? `Owed by ${txn.owedBy}${txn.settledBy ? ' ✓' : ''}` : (props.category?.name ?? 'Uncategorized')}
            {txn.tags?.length ? ` · #${txn.tags[0]}${txn.tags.length > 1 ? ` +${txn.tags.length - 1}` : ''}` : ''}
          </span>
          {props.account && <span class="row-detail-sub">{props.account.name}</span>}
        </span>
      </span>
    </button>
  );
}
