import { describe, expect, it } from 'vitest';
import { cardFinish, cardLabel, cardNetwork, guessNetwork, hasCard } from '../src/lib/cards';
import type { Account } from '../src/types';

const account = (over: Partial<Account>): Account => ({
  id: 'a',
  name: 'Card',
  type: 'credit',
  institution: '',
  openingBalance: 0,
  archived: false,
  createdAt: 0,
  ...over,
});

describe('cards', () => {
  it('are credit cards and the debit cards of checking accounts', () => {
    expect(hasCard({ type: 'credit' })).toBe(true);
    expect(hasCard({ type: 'checking' })).toBe(true);
    for (const type of ['savings', 'brokerage', 'loan', 'cash', 'wallet'] as const) expect(hasCard({ type })).toBe(false);
  });

  it('guess the network only when the bank is the network', () => {
    expect(guessNetwork('Discover', 'Discover it')).toBe('discover');
    expect(guessNetwork('', 'Discover Credit card')).toBe('discover');
    expect(guessNetwork('American Express', 'Gold')).toBe('amex');
    expect(guessNetwork('', 'Amex Blue Cash')).toBe('amex');
    expect(guessNetwork('Chase', 'Sapphire')).toBeUndefined();
    // Not a word on its own: no guess.
    expect(guessNetwork('', 'Discovery Fund')).toBeUndefined();
  });

  it('keep the network picked for them over the guess', () => {
    expect(cardNetwork(account({ institution: 'Discover' }))).toBe('discover');
    expect(cardNetwork(account({ institution: 'Discover', cardNetwork: 'visa' }))).toBe('visa');
    expect(cardNetwork(account({ institution: 'Citizens' }))).toBeUndefined();
  });

  it('are in your accent when credit and black when debit, unless picked', () => {
    expect(cardFinish(account({ type: 'credit' }))).toBe('accent');
    expect(cardFinish(account({ type: 'checking' }))).toBe('midnight');
    expect(cardFinish(account({ type: 'checking', cardFinish: 'titanium' }))).toBe('titanium');
  });

  it('read out their name, kind, last 4 and balance', () => {
    expect(cardLabel(account({ name: 'Discover it', institution: 'Discover', last4: '2179' }), -50300)).toBe(
      'Discover it, Discover credit card ending in 2179, $503.00 owed',
    );
    expect(cardLabel(account({ name: 'New Checking', type: 'checking' }), 1786400)).toBe('New Checking, debit card, $17,864.00 balance');
    // Paid off past zero: nothing owed.
    expect(cardLabel(account({ name: 'Card' }), 1200)).toBe('Card, credit card, $0.00 owed');
  });
});
