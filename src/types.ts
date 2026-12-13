/** Money is always stored as integer cents. Negative = money leaving the account. */
export type Cents = number;

/** Calendar date as 'YYYY-MM-DD' (no time zone surprises). */
export type ISODate = string;

/** 'wallet' is a payment app's balance: Venmo, Cash App, Apple Cash. */
export type AccountType =
  | 'checking'
  | 'savings'
  | 'credit'
  | 'brokerage'
  | 'cd'
  | 'roth-ira'
  | 'ira'
  | '401k'
  | 'roth-401k'
  | 'vehicle'
  | 'cash'
  | 'wallet'
  | 'loan'
  | 'other';

export type PaymentApp = 'venmo' | 'cashapp' | 'applecash';

/** Details from a payment app (Venmo, Cash App, Apple Cash). */
export interface TxnP2P {
  app: PaymentApp;
  /** The friend (or shop) on the other side. */
  person?: string;
  note?: string;
  kind?: 'payment' | 'transfer' | 'purchase' | 'reward' | 'other';
  /** Paid straight from a bank or card instead of the app balance. */
  fundedFrom?: string;
  /**
   * Waiting for the bank's line: the payment and the money in from the bank sit in the app account as
   * a pair sharing `ref`, and merge into the bank's line once that's imported.
   */
  role?: 'payment' | 'funding';
  ref?: string;
  /** On a bank line that the app's details were merged into: that app line's import id. */
  appImportId?: string;
}

/** The network on a card (see lib/cards.ts). */
export type CardNetwork = 'visa' | 'mastercard' | 'amex' | 'discover';
/** How a card looks: your accent, black, titanium, or one of the six accent colors by its id. */
export type CardFinish = 'accent' | 'midnight' | 'titanium' | 'orange' | 'blue' | 'violet' | 'green' | 'pink' | 'graphite';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  institution: string;
  /** Last 4 digits of the account number, used to match OFX files to accounts. */
  last4?: string;
  /** Balance before the first transaction; account balance = openingBalance + sum(transactions). */
  openingBalance: Cents;
  archived: boolean;
  createdAt: number;
  /** Credit cards & loans: yearly interest rate as a decimal (0.2299 = 22.99%). Used by the calculators. */
  apr?: number;
  /** Credit cards & loans: the minimum monthly payment. */
  minPayment?: Cents;
  /** Credit cards: the credit limit, and the day of the month the statement closes (see lib/credit.ts). */
  creditLimit?: Cents;
  statementDay?: number;
  /** Savings, checking & CDs: the yearly yield as a decimal (0.041 = 4.1%). */
  apy?: number;
  /** CDs: when the current term started, and when it matures (see lib/cd.ts). */
  openedOn?: ISODate;
  maturesOn?: ISODate;
  /** CDs: the interest is paid into another account, so the CD itself stays at what was deposited. */
  interestPaidOut?: boolean;
  /**
   * 401(k)s: the share of your pay you put in (0.06 = 6%), and your employer's match: this share of
   * what you put in (0.5 = 50%), on up to this share of your pay (see lib/k401.ts).
   */
  contributionRate?: number;
  employerMatch?: number;
  employerMatchUpTo?: number;
  /**
   * Investment accounts with holdings (see lib/holdings.ts): the cash in the account as your brokerage
   * showed it on a day (trades and dividends move it from there), and the tickers whose dividends are
   * paid out as cash instead of buying more shares.
   */
  cash?: { amount: Cents; date: ISODate };
  cashDividends?: string[];
  /** A hidden account that still counts in net worth history before this day (a CD you cashed out). */
  closedOn?: ISODate;
  /** Credit cards and checking (its debit card): the network printed on the card, and how the card looks. */
  cardNetwork?: CardNetwork;
  cardFinish?: CardFinish;
  /**
   * Investment accounts: the day of the last positions file imported into it (Import Positions). Its
   * bank file lines up to then are counted in those positions already (see lib/bankTrades.ts).
   */
  positionsOn?: ISODate;
  /** Last day the balance was confirmed to match the bank's. */
  checkedOn?: ISODate;
  /** When that confirmation was made (ms), to know which imports it already counted. */
  balanceSetAt?: number;
}

export interface Split {
  id: string;
  /** Signed like transactions; all parts add up to the transaction's amount. */
  amount: Cents;
  categoryId: string;
  note?: string;
  /** This part was for someone else: who owes it back. */
  owedBy?: string;
  /** When it was paid back: the repayment's transaction id, or 'untracked'. */
  settledBy?: string;
}

export type TransactionSource = 'manual' | 'csv' | 'ofx';

/**
 * Where a transaction's category came from. Your own choices teach the AI the most; guesses count
 * less, and AI picks you haven't reviewed yet ('ai') never teach it at all.
 */
export type CategorySource = 'user' | 'rule' | 'history' | 'bank' | 'keyword' | 'default' | 'ai';

export interface Transaction {
  id: string;
  accountId: string;
  date: ISODate;
  amount: Cents;
  /** Raw description as provided by the bank (or typed in). */
  description: string;
  /** Cleaned-up merchant name shown in the UI. */
  payee: string;
  categoryId: string;
  /** Missing on transactions from before this was tracked. */
  categorySource?: CategorySource;
  /**
   * Parts of this transaction, each with its own category (they add up to `amount`). A part paid for
   * someone else has `owedBy` and doesn't count as your spending.
   */
  splits?: Split[];
  /** Trips, events, anything: e.g. ["Italy 2026"]. */
  tags?: string[];
  /** The whole transaction was for someone else (category "Owed to Me"): who owes it. */
  owedBy?: string;
  /** When what's owed was paid back: the repayment's transaction id, or 'untracked' (cash etc.). */
  settledBy?: string;
  /** From a payment app, or a bank line merged with one. */
  p2p?: TxnP2P;
  notes: string;
  source: TransactionSource;
  /** Stable identifier used to skip duplicates when re-importing overlapping files. */
  importId?: string;
  /** Ids of the same transaction in other file formats (a CSV row that matched this QFX row). */
  altImportIds?: string[];
  /** Money into an IRA: the tax year it counts toward (see lib/ira.ts). */
  contributionYear?: number;
  /** That contribution's bank line (money leaving checking), when it was spotted in a bank file. */
  contributionFrom?: string;
  /** What a brokerage line bought or sold, from the file's Symbol and Quantity columns (lib/bankTrades.ts). */
  security?: { ticker: string; shares?: number };
  /** A purchase or sale in it that you've kept out of the account's holdings. */
  noTrade?: boolean;
  createdAt: number;
}

export type CategoryGroup = 'expense' | 'income' | 'transfer';

export interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
  group: CategoryGroup;
  order: number;
  /** Hidden from pickers (existing transactions keep it). */
  hidden?: boolean;
}

export interface Rule {
  id: string;
  /** Case-insensitive text that must appear in the transaction description or payee. */
  match: string;
  /** Optional replacement payee name. */
  payee?: string;
  /** Optional category to assign. */
  categoryId?: string;
  createdAt: number;
}

/** Remembered CSV column layout, keyed by the file's header signature. */
export interface CsvMapping {
  signature: string;
  date: number;
  description: number;
  amount: number | null;
  debit: number | null;
  credit: number | null;
  category: number | null;
  /** Column whose value says "debit"/"credit" when amounts are unsigned. */
  type: number | null;
  /** Multiply amounts by -1 (for exports where purchases are positive). */
  invert: boolean;
  /** Leave out lines with no amount or an amount of zero (the Apple Pay log, where Wallet sometimes passes none). */
  skipZero?: boolean;
  /** Account this layout was last imported into. */
  accountId?: string;
  /** A clean store name column (Rocket Money's "Custom Name", then "Name"). */
  payee?: number[];
  /** A brokerage's Symbol and Quantity columns: what each line bought or sold, and how many shares. */
  symbol?: number | null;
  quantity?: number | null;
  /**
   * Columns naming the account each row is from, for files with several accounts (Rocket Money, Fidelity).
   * `bank` names the institution for a whole file that doesn't have a column for it.
   */
  sourceAccount?: { institution: number | null; name: number | null; number: number | null; type: number | null; bank?: string };
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

export type Frequency = 'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'quarterly' | 'yearly';

export type RecurringKind = 'subscription' | 'bill' | 'loan' | 'income' | 'card-payment' | 'trial';

/** How to predict the next charge: average of the last 3, the last one, or a typed-in amount. */
export type AmountMode = 'average' | 'last' | 'manual';

export interface Recurring {
  id: string;
  name: string;
  kind: RecurringKind;
  frequency: Frequency;
  /** Case-insensitive text that identifies this charge in a transaction's description or payee. */
  match: string;
  /** When set, only charges within about ±20% of this amount match (used to split Apple bills). */
  matchAmount?: Cents;
  /** Show `name` on its charges instead of their payee: an Apple charge shown as “Apple Music”. */
  showName?: boolean;
  /** Typical amount, signed like transactions (negative = money out). Used for the 'manual' mode. */
  amount: Cents;
  /** Overrides the default prediction mode from Settings. */
  amountMode?: AmountMode;
  /** Due day of month for monthly / quarterly / yearly schedules. */
  dayOfMonth?: number;
  /** The two due days for twice-a-month schedules, e.g. [1, 15]. */
  days?: [number, number];
  /** Last known payment date; matched transactions later than this take over automatically. */
  lastPaidOn?: ISODate;
  /** Account it's usually paid from (informational). */
  accountId?: string;
  categoryId?: string;
  status: 'active' | 'cancelled';
  cancelledOn?: ISODate;
  cancelUrl?: string;
  /** For free trials: the day it turns into a paid subscription. */
  trialEndsOn?: ISODate;
  notes?: string;
  createdAt: number;
}

/** A monthly spending limit for one category. Each month starts fresh (no rollover). */
export interface Budget {
  categoryId: string;
  limit: Cents;
  createdAt: number;
}

/** A value you entered for an investment account or vehicle on a given day. */
export interface Valuation {
  id: string;
  accountId: string;
  date: ISODate;
  value: Cents;
}

/**
 * Buying or selling a stock, ETF or fund in an investment account (see lib/holdings.ts). You say how
 * much and when; the shares come from that day's price unless you give them.
 */
export interface Trade {
  id: string;
  accountId: string;
  /** Upper case, as the price service knows it: "VTI", "BRK.B". */
  ticker: string;
  date: ISODate;
  kind: 'buy' | 'sell';
  /** What it cost, or what the sale brought in (always positive). */
  amount: Cents;
  /**
   * What the shares cost, when that isn't `amount`: an imported position is bought at its value that day,
   * and keeps what was paid for it (its cost basis) for its gain.
   */
  basis?: Cents;
  /**
   * Shares already held that day, bought on or before it (when isn't known): where an imported position
   * starts. Whether they're long-term isn't known until a year after it.
   */
  opening?: boolean;
  /** Shares as they were that day (before later splits). Without them, amount ÷ that day's close. */
  shares?: number;
  /** A sale of every share held then. */
  all?: boolean;
  /**
   * The bank file line it was read from ("YOU BOUGHT … (FXAIX)", see lib/bankTrades.ts): deleting that
   * line, or undoing its import, takes this with it.
   */
  txnId?: string;
  /** Paid for with the account's cash (a buy), or the money stayed in it as cash (a sale). */
  cash?: boolean;
  source: 'manual' | 'import';
  createdAt: number;
}

/** What the app knows about a ticker you hold. */
export interface Security {
  ticker: string;
  name: string;
  /** "Common Stock", "ETF", "Mutual Fund"… */
  type?: string;
  /** Prices you typed in, per share as it traded that day: for ones the price service doesn't have. */
  manualPrices?: { date: ISODate; price: number }[];
  /** What it holds, as you set it (see lib/mix.ts): 'us', 'intl', 'bonds', 'realestate', 'cash' or 'other'. */
  kind?: string;
  /** A company's sector, as you set it. */
  sector?: string;
}

/** Save up to `target` in a linked account, optionally by a date. */
export interface Goal {
  id: string;
  name: string;
  emoji: string;
  target: Cents;
  targetDate?: ISODate;
  accountId: string;
  createdAt: number;
}
