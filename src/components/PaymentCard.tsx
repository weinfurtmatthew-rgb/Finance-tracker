import type { Account, CardNetwork } from '../types';
import { cardFinish, cardLabel, cardNetwork } from '../lib/cards';
import { isLiability } from '../lib/balances';
import { Money } from './ui';

/** The network's name as it's printed on cards, in plain type (no logos). */
export const NETWORK_TEXT: Record<CardNetwork, string> = { visa: 'VISA', mastercard: 'mastercard', amex: 'AMEX', discover: 'DISCOVER' };

/** The contact chip: gold (from the stylesheet, so no SVG ids repeat across cards) with its contact lines. */
function Chip() {
  return (
    <span class="pc-chip" aria-hidden="true">
      <svg viewBox="0 0 44 34" fill="none" stroke="rgba(90,64,18,.42)" stroke-width="1.2">
        <path d="M1 12h12M1 22h12M31 12h12M31 22h12M13 1v32M31 1v32M13 17h18" />
      </svg>
    </span>
  );
}

/** Tap to pay: four widening arcs. */
function Contactless() {
  return (
    <svg class="pc-nfc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={2} stroke-linecap="round" aria-hidden="true">
      <path d="M6.5 9a4.5 4.5 0 0 1 0 6M10 7a8 8 0 0 1 0 10M13.5 5a11.5 11.5 0 0 1 0 14M17 3a15 15 0 0 1 0 18" />
    </svg>
  );
}

/**
 * A credit card, or a checking account's debit card, drawn as the card: its name (and bank), what's on it, the
 * last 4 digits (the rest is never kept) and its network, in the finish picked for it (lib/cards.ts). With
 * `onClick` it's a button that opens the account.
 */
export function PaymentCard(props: { account: Account; balance: number; big?: boolean; onClick?: () => void }) {
  const a = props.account;
  const owed = isLiability(a);
  const network = cardNetwork(a);
  const bank = a.institution.trim();
  const showBank = bank && !a.name.toLowerCase().includes(bank.toLowerCase());
  const face = (
    <>
      <span class="pc-top">
        <span class="pc-name">
          <span class="pc-title">{a.name}</span>
          {showBank && <small>{bank}</small>}
        </span>
        <span class="pc-amount">
          <Money cents={owed ? Math.max(0, -props.balance) : props.balance} />
          <small>{owed ? 'owed' : 'balance'}</small>
        </span>
      </span>
      <span class="pc-mid">
        <Chip />
        <Contactless />
      </span>
      <span class="pc-num">
        <span>••••</span>
        <span>••••</span>
        <span>••••</span>
        {a.last4 ? <b>{a.last4}</b> : <span>••••</span>}
      </span>
      <span class="pc-bot">
        <span>{a.type === 'credit' ? 'Credit' : 'Debit'}</span>
        {network && <span class={`pc-net net-${network}`}>{NETWORK_TEXT[network]}</span>}
      </span>
    </>
  );
  const cls = `pay-card${props.big ? ' big' : ''}`;
  const label = cardLabel(a, props.balance);
  return props.onClick ? (
    <button type="button" class={cls} data-finish={cardFinish(a)} aria-label={label} onClick={props.onClick}>
      {face}
    </button>
  ) : (
    <div class={cls} data-finish={cardFinish(a)} role="img" aria-label={label}>
      {face}
    </div>
  );
}
