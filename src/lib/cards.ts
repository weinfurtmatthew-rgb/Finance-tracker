import type { Account, CardFinish, CardNetwork } from '../types';
import { ACCENTS } from './appearance';
import { formatMoney } from './money';

/**
 * Your cards as cards: a credit card, and the debit card of a checking account. Only the last 4 digits are
 * ever kept (from your bank's files, or typed in); the network is picked once per card or guessed from the
 * bank, and the finish defaults to your accent for credit and black for debit.
 */
export const hasCard = (a: Pick<Account, 'type'>) => a.type === 'credit' || a.type === 'checking';

export const NETWORKS: { value: CardNetwork; label: string }[] = [
  { value: 'visa', label: 'Visa' },
  { value: 'mastercard', label: 'Mastercard' },
  { value: 'amex', label: 'American Express' },
  { value: 'discover', label: 'Discover' },
];

/** The networks that are also the bank: their own cards are always theirs. */
export function guessNetwork(institution: string, name: string): CardNetwork | undefined {
  const text = `${institution} ${name}`;
  if (/\bdiscover\b/i.test(text)) return 'discover';
  if (/\b(american express|amex)\b/i.test(text)) return 'amex';
  return undefined;
}

export const cardNetwork = (a: Account): CardNetwork | undefined => a.cardNetwork ?? guessNetwork(a.institution, a.name);

export const FINISHES: { value: CardFinish; label: string }[] = [
  { value: 'accent', label: 'Your accent' },
  { value: 'midnight', label: 'Black' },
  { value: 'titanium', label: 'Titanium' },
  ...ACCENTS.map((x) => ({ value: x.id, label: x.label })),
];

export const cardFinish = (a: Account): CardFinish => a.cardFinish ?? (a.type === 'credit' ? 'accent' : 'midnight');

/**
 * What a card says to VoiceOver: "Discover it, credit card ending in 2179, $503.00 owed". `balance` is the
 * account's balance (negative when a card is owed).
 */
export function cardLabel(a: Account, balance: number): string {
  const kind = a.type === 'credit' ? 'credit card' : 'debit card';
  const network = NETWORKS.find((n) => n.value === cardNetwork(a))?.label;
  const owed = a.type === 'credit';
  return [
    a.name,
    `${network ? `${network} ` : ''}${kind}${a.last4 ? ` ending in ${a.last4}` : ''}`,
    owed ? `${formatMoney(Math.max(0, -balance))} owed` : `${formatMoney(balance)} balance`,
  ].join(', ');
}
