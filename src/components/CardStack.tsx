import type { Account } from '../types';
import { cardFinish, cardNetwork } from '../lib/cards';
import { NETWORK_TEXT } from './PaymentCard';

/**
 * Your cards stacked under Activity's total, like a wallet: the front one shows its name, last 4 digits and
 * network, and the edges of up to two more peek above it. Tap the front card to show only its transactions
 * (tap again for everything); tap an edge to bring that card forward and show only its transactions.
 */
export function CardStack(props: { cards: Account[]; selected?: string; onSelect: (id: string | undefined) => void }) {
  const front = props.cards.find((c) => c.id === props.selected) ?? props.cards[0];
  const behind = props.cards.filter((c) => c !== front).slice(0, 2);
  const showing = props.selected === front.id;
  const network = cardNetwork(front);
  return (
    <div class="card-stack" style={{ '--peeks': behind.length }}>
      {behind.map((c, i) => (
        <button
          type="button"
          key={c.id}
          class={`stack-card behind b${i + 1}`}
          data-finish={cardFinish(c)}
          aria-label={`Show only ${c.name}`}
          onClick={() => props.onSelect(c.id)}
        />
      ))}
      <button
        type="button"
        key={front.id}
        class="stack-card front"
        data-finish={cardFinish(front)}
        aria-pressed={showing}
        aria-label={showing ? `Showing only ${front.name}. Show every account` : `Show only ${front.name}`}
        onClick={() => props.onSelect(showing ? undefined : front.id)}
      >
        <span class="sc-row">
          <span class="sc-name">{front.name}</span>
          {network && <span class={`pc-net net-${network}`}>{NETWORK_TEXT[network]}</span>}
        </span>
        <span class="sc-row sc-sub">
          <span class="sc-num">•••• {front.last4 ?? '••••'}</span>
          <span>{showing ? 'Only this card' : front.type === 'credit' ? 'Credit' : 'Debit'}</span>
        </span>
      </button>
    </div>
  );
}
