import { describe, expect, it } from 'vitest';
import { WALLET_LOG_HEADER, csvToDrafts, detectFormat, readCsv, withWalletHeader } from '../src/lib/csv';
import { groupBySource } from '../src/lib/sourceAccounts';

const LINES = [
  '2026-09-20,"Blue Bottle Coffee",4.50,"Discover it"',
  '2026-09-21,"Shaws",52.18,"Checking Debit"',
  '2026-09-21,"Mystery",0,"Discover it"',
  '2026-09-22,"Chipotle",$12.30,"Discover it"',
  '2026-09-23,"No Amount",,"Discover it"',
].join('\n');

const read = (text: string) => {
  const table = readCsv(withWalletHeader(text));
  const detected = detectFormat(table);
  return { table, ...detected, ...csvToDrafts(table, detected.mapping) };
};

describe('the Apple Pay log', () => {
  it('reads a file the Shortcut made, with no header row', () => {
    const r = read(LINES);
    expect(r.format).toBe('Apple Pay log');
    expect(r.drafts.map((d) => [d.date, d.description, d.amount])).toEqual([
      ['2026-09-20', 'Blue Bottle Coffee', -450],
      ['2026-09-21', 'Shaws', -5218],
      ['2026-09-22', 'Chipotle', -1230],
    ]);
  });

  it('reads one with the header row too, and the same either way', () => {
    const withHeader = read(`${WALLET_LOG_HEADER}\n${LINES}`);
    expect(withHeader.format).toBe('Apple Pay log');
    expect(withHeader.drafts).toEqual(read(LINES).drafts);
  });

  it('leaves out lines Wallet gave no amount (or zero) for, and counts them', () => {
    expect(read(LINES).skipped).toBe(2);
  });

  it('sends each card to its own account', () => {
    const groups = groupBySource(read(LINES).drafts);
    expect(groups.map((g) => [g.account.name, g.drafts.length])).toEqual([
      ['Discover it', 2],
      ['Checking Debit', 1],
    ]);
  });

  it('shows no sign of itself in a file that is something else', () => {
    const bank = 'Date,Description,Amount\n04/01/2026,RENT,-1650.00\n';
    expect(withWalletHeader(bank)).toBe(bank);
    expect(detectFormat(readCsv(bank)).format).not.toBe('Apple Pay log');
    // A headerless file of another shape isn't given the log's header.
    const other = '2026-09-20,Coffee,4.50\n2026-09-21,Lunch,9.00\n';
    expect(withWalletHeader(other)).toBe(other);
    const words = '2026-09-20,"Coffee","four fifty","Visa"\n';
    expect(withWalletHeader(words)).toBe(words);
    expect(withWalletHeader('')).toBe('');
  });

  it('handles a Windows-style or byte-order-marked file', () => {
    const r = read(`﻿${LINES.replace(/\n/g, '\r\n')}\r\n`);
    expect(r.format).toBe('Apple Pay log');
    expect(r.drafts).toHaveLength(3);
  });
});
