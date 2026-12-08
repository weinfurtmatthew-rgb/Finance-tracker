import { readFileSync } from 'node:fs';
import { expect, fixture, test, type App } from './helpers';
import { closeOn, DAYS, mockTwelveData, MOCK_KEY, SPY, type MockTicker } from './prices';

// The app's clock is frozen at Sep 29, 2026 (before the market opens): the latest close is Sep 28's.

/** A fund that split 2-for-1 on Jun 15 and paid $0.90 a share (in today's shares) on Mar 25. */
const VTI: MockTicker = {
  ticker: 'VTI',
  name: 'Vanguard Total Stock Market Index Fund ETF',
  type: 'ETF',
  exchange: 'NYSE',
  price: (i) => 240 + 0.1 * i,
  splits: [['2026-06-15', 2]],
  dividends: [['2026-03-25', 0.9]],
};

const money = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const wholeMoney = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

async function addInvestmentAccount(app: App, name: string, type: string, last4?: string) {
  await app.tab('Net Worth');
  await app.page
    .getByRole('button', { name: /^Add (account|Account)$/ })
    .first()
    .click();
  await app.field('Name').locator('input').fill(name);
  await app.field('Type').locator('select').selectOption(type);
  if (last4) await app.field('Last 4 digits').locator('input').fill(last4);
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await app.closeSheets();
  await app.page.locator('.row', { hasText: name }).first().click();
}

test('stocks: prices with your own key, a purchase by amount and date, a split, a dividend and a sale @smoke', async ({ app, page }) => {
  const requests = await mockTwelveData(page, [VTI, SPY]);
  await page.reload();
  await addInvestmentAccount(app, 'Fidelity Brokerage', 'brokerage');
  const holdings = app.sheet().locator('.section', { hasText: 'Holdings' });
  await expect(holdings).toContainText('With a free price key (Settings → Stock Prices), how much you put in and when is enough.');

  // Turning prices on: a key it doesn't accept, then yours.
  await holdings.getByRole('button', { name: 'Turn On Stock Prices' }).click();
  await expect(app.sheet()).toContainText('The app asks Twelve Data only for prices, by ticker symbol');
  await app.field('API key').locator('input').fill('not-my-key');
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(app.sheet()).toContainText('Twelve Data didn’t accept this key.');
  await app.field('API key').locator('input').fill(MOCK_KEY);
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toHaveText('Stock prices on');
  await expect(app.sheet()).toContainText('•••• -key');
  await app.sheet().locator('.sheet-header button').first().click();

  // $1,000 into VTI on Jan 5: found by name, and the shares come from that day's close ($500.80 before the split).
  await holdings.getByRole('button', { name: 'Add a Stock, ETF or Fund' }).click();
  await app.field('Ticker').locator('input').fill('total stock');
  await app.sheet().locator('.row', { hasText: 'Vanguard Total Stock Market' }).click();
  await app.field('Amount').locator('input').fill('1000');
  await app.field('Date').locator('input').fill('2026-01-05');
  const jan5 = closeOn(VTI, '2026-01-05');
  const bought = 1000 / jan5;
  const shares = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 });
  await expect(app.sheet()).toContainText(`About ${shares(bought / 2)} shares at ${money(jan5 * 2 * 100)}, the close on Jan 5.`);
  await expect(app.sheet()).toContainText(`After its 2-for-1 split on Jun 15, that’s ${shares(bought)} shares today.`);
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toHaveText('VTI added');

  // The Mar 25 dividend bought more shares at that day's close; today it's worth Sep 28's close.
  const dividend = Math.round(0.9 * bought * 100);
  const held = bought + dividend / 100 / closeOn(VTI, '2026-03-25');
  const last = closeOn(VTI, '2026-09-28');
  const value = Math.round(held * last * 100);
  await expect(app.sheet().locator('.detail-big')).toHaveText(money(value));
  await expect(holdings.locator('.holding-row', { hasText: 'VTI' })).toContainText(`${shares(held)} shares · ${money(last * 100)}`);
  await expect(holdings).toContainText('Prices from Twelve Data, as of the close Sep 28.');

  // Up close: what it cost (the purchase and the reinvested dividend), the gain, and its trades.
  await holdings.locator('.holding-row', { hasText: 'VTI' }).click();
  const cost = 100_000 + dividend;
  const hero = app.sheet().locator('.detail-hero-card');
  await expect(hero).toContainText(`${shares(held)} shares at ${money(last * 100)} · close Sep 28 · ETF`);
  await expect(hero).toContainText(`Cost${wholeMoney(cost)}`);
  await expect(hero).toContainText(`Dividends${wholeMoney(dividend)}`);
  await expect(hero).toContainText(`Gain+${wholeMoney(value - cost)}+${(((value - cost) / cost) * 100).toFixed(1)}%`);
  await expect(app.sheet().locator('.section', { hasText: 'Trades' })).toContainText(
    `Bought $1,000.00Jan 5 · ${shares(bought / 2)} shares at ${money(jan5 * 2 * 100)}`,
  );
  await expect(app.sheet().locator('.section', { hasText: 'Dividends' })).toContainText('Mar 25$0.90 a share');

  // Selling $500 on Aug 3, kept in the account as cash.
  await app.sheet().getByRole('button', { name: 'Sell', exact: true }).click();
  await app.field('Amount').locator('input').fill('500');
  await app.field('Date').locator('input').fill('2026-08-03');
  await expect(app.sheet().getByRole('switch', { name: 'Kept in this account as cash' })).toBeChecked();
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toHaveText('Sale of VTI added');
  await app.sheet().locator('.sheet-header button').first().click();
  const left = held - 500 / closeOn(VTI, '2026-08-03');
  await expect(holdings.locator('.row', { hasText: 'Cash' })).toContainText('$500');
  await expect(app.sheet().locator('.detail-big')).toHaveText(money(Math.round(left * last * 100) + 50_000));
  await app.closeSheets();

  // Net Worth: valued from its holdings, with no "update its value" reminder.
  await app.tab('Net Worth');
  await expect(page.locator('button.row', { hasText: 'Fidelity Brokerage' })).toContainText('1 holding · prices Sep 28');
  await expect(page.getByText('Update Investment & Vehicle Values')).toHaveCount(0);

  // Only what's needed was asked for: the key twice, the search, and VTI's closes three ways (once), then
  // the S&P 500's to compare with.
  await expect.poll(() => requests.filter((r) => r.startsWith('/time_series')).length).toBe(6);
  expect(requests.filter((r) => r.startsWith('/time_series')).map((r) => new URLSearchParams(r.split('?')[1]).get('symbol'))).toEqual([
    'VTI',
    'VTI',
    'VTI',
    'SPY',
    'SPY',
    'SPY',
  ]);
  expect(requests.filter((r) => r.startsWith('/api_usage'))).toHaveLength(2);
  expect(requests.every((r) => !r.startsWith('/symbol_search') || !r.includes('apikey'))).toBe(true);
  await app.settings('Stocks & AI');
  await expect(app.sheet().locator('.row', { hasText: 'Twelve Data' })).toContainText('11 of 800 requests used today');
});

test('stocks without a key: shares and a price you type in, and nothing is sent anywhere', async ({ app, page }) => {
  const requests = await mockTwelveData(page, [VTI, SPY]);
  await page.reload();
  await addInvestmentAccount(app, 'Fidelity Roth IRA', 'roth-ira');
  const holdings = app.sheet().locator('.section', { hasText: 'Holdings' });
  await holdings.getByRole('button', { name: 'Add a Stock, ETF or Fund' }).click();
  await app.field('Ticker').locator('input').fill('fxaix');
  await app.field('Name').locator('input').fill('Fidelity 500 Index Fund');
  await app.field('Amount').locator('input').fill('2000');
  await app.field('Date').locator('input').fill('2026-03-02');
  await expect(app.sheet()).toContainText('Without a price key, add the shares too');
  await app.sheet().getByRole('switch', { name: 'I know the shares' }).check();
  await app.field('Shares').locator('input').fill('10');
  await expect(app.sheet()).toContainText('$200.00 a share.');
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toHaveText('FXAIX added');
  await expect(holdings.locator('.holding-row', { hasText: 'FXAIX' })).toContainText('Fidelity 500 Index Fund');
  await expect(holdings.locator('.holding-row', { hasText: 'FXAIX' })).toContainText('10 shares · $200.00');
  await expect(app.sheet().locator('.detail-big')).toHaveText('$2,000.00');

  // Today's price, from the brokerage.
  await holdings.locator('.holding-row', { hasText: 'FXAIX' }).click();
  await expect(app.sheet()).toContainText('Without a price key, it’s valued at the prices you enter.');
  await app.field('Price today').locator('input').fill('230');
  await app.sheet().getByRole('button', { name: 'Save Price' }).click();
  await expect(page.locator('.toast')).toHaveText('Price saved');
  await expect(app.sheet().locator('.detail-big')).toHaveText('$2,300.00');
  await expect(app.sheet().locator('.detail-hero-card')).toContainText('Gain+$300+15.0%');
  await app.closeSheets();
  await app.tab('Net Worth');
  await expect(page.locator('.section', { hasText: 'Retirement' }).locator('.row', { hasText: 'Fidelity Roth IRA' })).toContainText('$2,300.00');
  expect(requests).toEqual([]);
});

test('portfolio: what it all comes to, by period, next to the S&P 500 @smoke', async ({ app, page }) => {
  await mockTwelveData(page, [VTI, SPY]);
  await page.reload();
  await app.settings('Stocks & AI');
  await app.sheet().locator('.row', { hasText: 'Twelve Data' }).click();
  await app.field('API key').locator('input').fill(MOCK_KEY);
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toHaveText('Stock prices on');
  await app.closeSheets();

  // VTI in two accounts: $1,000 on Jan 5 and $500 on Mar 2.
  const buys: [string, string, number, string][] = [
    ['Brokerage', 'brokerage', 1000, '2026-01-05'],
    ['Roth IRA', 'roth-ira', 500, '2026-03-02'],
  ];
  for (const [name, type, amount, date] of buys) {
    await addInvestmentAccount(app, name, type);
    await app.sheet().getByRole('button', { name: 'Add a Stock, ETF or Fund' }).click();
    await app.field('Ticker').locator('input').fill('VTI');
    await app.sheet().locator('.row', { hasText: 'Vanguard Total Stock Market' }).click();
    await app.field('Amount').locator('input').fill(String(amount));
    await app.field('Date').locator('input').fill(date);
    await expect(app.sheet()).toContainText('shares today');
    await app.sheet().getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.toast')).toHaveText('VTI added');
    await app.closeSheets();
  }

  // Each bought at its day's close, and the Mar 25 dividend bought more shares in both.
  const last = closeOn(VTI, '2026-09-28');
  const worth = (amount: number, date: string) => {
    const bought = amount / closeOn(VTI, date);
    const shares = bought + Math.round(0.9 * bought * 100) / 100 / closeOn(VTI, '2026-03-25');
    return { shares, value: Math.round(shares * last * 100) };
  };
  const [a, b] = buys.map(([, , amount, date]) => worth(amount, date));
  const total = a.value + b.value;
  await app.tab('Browse');
  await expect(app.browseCard('Investments')).toContainText(wholeMoney(total));
  await app.browseCard('Investments').click();
  // Investments is a page: the figure big on it, how it moved as a pill, the period above its chart.
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: 'Investments', level: 1 })).toBeVisible();
  const hero = main.locator('.page-hero');
  await expect(hero.locator('.page-hero-figure')).toHaveText(total % 100 === 0 ? wholeMoney(total) : money(total));
  await expect(hero.locator('.page-pill')).toContainText('this month');
  const period = (name: string) => main.locator('.chart-controls').getByRole('tab', { name }).click();
  const chart = main.getByRole('figure', { name: /^Your investments/ });

  // Since the first purchase: the gain leaves out what went in, and the percent is VTI's own return.
  await period('All');
  const yours = ((closeOn(VTI, '2026-03-25') + 0.9) / closeOn(VTI, '2026-01-05')) * (last / closeOn(VTI, '2026-03-25')) - 1;
  const pct = (x: number) => `+${(x * 100).toFixed(1)}%`;
  await expect(hero.locator('.page-pill')).toHaveText(`▲ ${wholeMoney(total - 150_000)} (${pct(yours)}) since you started`);
  await expect(chart).toBeVisible();
  const vs = main.locator('.section', { hasText: 'Vs the S&P 500' });
  const row = (title: string) => vs.locator('.row').filter({ has: page.locator('.row-title', { hasText: new RegExp(`^${title}$`) }) });
  await expect(row('Yours')).toContainText(pct(yours));
  const spy = (d: string) => closeOn(SPY, d);
  await expect(row('S&P 500')).toContainText(pct(spy('2026-09-28') / spy('2026-01-05') - 1));
  const sameMoney = Math.round((100_000 / spy('2026-01-05') + 50_000 / spy('2026-03-02')) * spy('2026-09-28'));
  await expect(row('Same money in the S&P 500')).toContainText(wholeMoney(sameMoney));

  const holding = main.locator('.section', { hasText: 'Holdings' }).locator('.holding-row', { hasText: 'VTI' });
  await expect(holding).toContainText('100% of it · 2 accounts');
  // What went in since you started, as a tile.
  await expect(main.locator('.stat-strip .stat', { hasText: 'Put in' })).toContainText('$1,500');
  await expect(main).toContainText('Prices from Twelve Data, as of the close Sep 28.');

  // Today: since the close before Sep 28's (no chart for a day).
  await period('1D');
  const day =
    Math.round(a.shares * last * 100) +
    Math.round(b.shares * last * 100) -
    Math.round(a.shares * closeOn(VTI, '2026-09-25') * 100) -
    Math.round(b.shares * closeOn(VTI, '2026-09-25') * 100);
  await expect(hero.locator('.page-pill')).toHaveText(`▲ ${wholeMoney(day)} (${pct(last / closeOn(VTI, '2026-09-25') - 1)}) today`);
  await expect(chart).toHaveCount(0);
});

test('portfolio: the mix, a company that’s a lot of it, a target mix, and dividends', async ({ app, page }) => {
  const AAPL: MockTicker = { ticker: 'AAPL', name: 'Apple Inc.', type: 'Common Stock', exchange: 'NASDAQ', price: (i) => 190 + 0.12 * i };
  const BND: MockTicker = { ticker: 'BND', name: 'Vanguard Total Bond Market Index Fund ETF', type: 'ETF', exchange: 'NASDAQ', price: (i) => 72 + 0.01 * i };
  await mockTwelveData(page, [VTI, AAPL, BND, SPY]);
  await page.reload();
  await app.settings('Stocks & AI');
  await app.sheet().locator('.row', { hasText: 'Twelve Data' }).click();
  await app.field('API key').locator('input').fill(MOCK_KEY);
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toHaveText('Stock prices on');
  await app.closeSheets();

  // $6,000 of VTI, $3,000 of Apple and $1,000 of BND, all on Jan 5.
  await addInvestmentAccount(app, 'Brokerage', 'brokerage');
  const buys: [MockTicker, string, number][] = [
    [VTI, 'Vanguard Total Stock Market', 6000],
    [AAPL, 'Apple Inc.', 3000],
    [BND, 'Vanguard Total Bond Market', 1000],
  ];
  for (const [m, pick, amount] of buys) {
    await app
      .sheet()
      .getByRole('button', { name: /^(Add a Stock, ETF or Fund|Add)$/ })
      .first()
      .click();
    await app.field('Ticker').locator('input').fill(m.ticker);
    await app.sheet().locator('.row', { hasText: pick }).click();
    await app.field('Amount').locator('input').fill(String(amount));
    await app.field('Date').locator('input').fill('2026-01-05');
    await expect(app.sheet()).toContainText('the close on Jan 5');
    await app.sheet().getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.toast')).toHaveText(`${m.ticker} added`);
  }
  await app.closeSheets();

  const at = (m: MockTicker, dollars: number) => Math.round((dollars / closeOn(m, '2026-01-05')) * closeOn(m, '2026-09-28') * 100);
  const bought = 6000 / closeOn(VTI, '2026-01-05');
  const dividend = Math.round(0.9 * bought * 100);
  const vti = Math.round((bought + dividend / 100 / closeOn(VTI, '2026-03-25')) * closeOn(VTI, '2026-09-28') * 100);
  const [aapl, bnd] = [at(AAPL, 3000), at(BND, 1000)];
  const total = vti + aapl + bnd;
  const share = (v: number) => `${Math.round((v / total) * 100)}%`;

  await app.tab('Browse');
  await app.browseCard('Investments').click();
  const mix = page
    .locator('main')
    .locator('.section')
    .filter({ has: page.locator('.section-title', { hasText: /^Mix/ }) });
  await expect(mix.locator('.ranked-row', { hasText: 'US stocks' })).toContainText(share(vti + aapl));
  await expect(mix.locator('.ranked-row', { hasText: 'Bonds' })).toContainText(share(bnd));
  const section = (title: string) =>
    page
      .locator('main')
      .locator('.section')
      .filter({ has: page.locator('.section-title', { hasText: new RegExp(`^${title}`) }) });
  await expect(section('Worth a look').locator('.row', { hasText: `AAPL is ${share(aapl)} of your investments` })).toContainText(
    'A bad year for one company would hit hard. Funds don’t count here: they hold many companies.',
  );
  await expect(section('Companies by sector').locator('.ranked-row', { hasText: 'Technology' })).toContainText(share(aapl));

  // Aiming for 60% US, 20% international, 20% bonds.
  await mix.getByRole('button', { name: 'Set Target' }).click();
  await app.field('US stocks').locator('input').fill('60');
  await app.field('International stocks').locator('input').fill('20');
  await app.field('Bonds').locator('input').fill('10');
  await expect(app.sheet()).toContainText('They add up to 90%: make it 100%.');
  await app.field('Bonds').locator('input').fill('20');
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toHaveText('Target mix saved');
  await expect(mix.locator('.ranked-row', { hasText: 'US stocks' })).toContainText('target 60%');
  const intl = section('Vs your target').locator('.row', { hasText: 'International stocks: 0%, target 20%' });
  await expect(intl).toContainText(`${wholeMoney(Math.round(0.2 * total))} more would put it on target`);

  // Dividends: VTI's in March, reinvested.
  const dividends = page
    .locator('main')
    .locator('.section')
    .filter({ has: page.locator('.section-title', { hasText: /^Dividends$/ }) });
  await expect(dividends.locator('.row', { hasText: 'Last 12 months' })).toContainText(wholeMoney(dividend));
  await expect(dividends.locator('.row', { hasText: 'Last 12 months' })).toContainText(`${wholeMoney(dividend)} reinvested`);
  await dividends.locator('.row', { hasText: 'Last 12 months' }).click();
  await expect(app.sheet().locator('.row', { hasText: 'VTI' })).toContainText(`${((0.9 / closeOn(VTI, '2026-09-28')) * 100).toFixed(1)}% yield`);
});

test('stocks: importing a positions file, then an updated one', async ({ app, page }) => {
  // Fidelity's file has two accounts; this one is ••••5678.
  await addInvestmentAccount(app, 'Fidelity Brokerage', 'brokerage', '5678');
  const input = app.sheet().getByLabel('Import positions from your brokerage');
  await input.setInputFiles(fixture('fidelity-positions.csv'));
  await expect(app.sheet().getByRole('heading', { name: 'Import Positions' })).toBeVisible();
  await expect(app.field('From').locator('select')).toHaveValue('Z12345678');
  await expect(app.field('As of').locator('input')).toHaveValue('2026-11-07');
  // Sep 29 is "today" here, before the file's day: it's set to today.
  await app.field('As of').locator('input').fill('2026-09-29');
  const into = app.sheet().locator('.section', { hasText: 'Into Fidelity Brokerage' });
  await expect(into.locator('.row', { hasText: 'VTI' })).toContainText('new: 20 shares, $5,502');
  await expect(into.locator('.row', { hasText: 'AAPL' })).toContainText('new: 15.5 shares, $3,565');
  await expect(into.locator('.row', { hasText: 'FXAIX' })).toContainText('new: 25.123 shares, $4,909');
  await expect(into.locator('.row', { hasText: 'Cash' })).toContainText('$1,235');
  await expect(into).not.toContainText('FZROX');
  await app.sheet().getByRole('button', { name: 'Import' }).click();
  await expect(page.locator('.toast')).toHaveText('Imported 3 positions');

  // Worth what the file said, with each one's gain against its cost basis.
  await expect(app.sheet().locator('.detail-big')).toHaveText('$15,210.59');
  const holdings = app.sheet().locator('.section', { hasText: 'Holdings' });
  await expect(holdings.locator('.holding-row', { hasText: 'VTI' })).toContainText('20 shares · $275.10');
  await expect(holdings.locator('.holding-row', { hasText: 'VTI' })).toContainText('+19.6%');
  await expect(holdings.locator('.row', { hasText: 'Cash' })).toContainText('$1,235');

  // A month on: 5 more shares of VTI, and Apple sold.
  const later = readFileSync(fixture('fidelity-positions.csv'), 'utf8')
    .replace(
      'Z12345678,Individual,VTI,VANGUARD INDEX FDS VANGUARD TOTAL STK MKT ETF,20,$275.10,+$1.20,$5502.00',
      'Z12345678,Individual,VTI,VANGUARD INDEX FDS VANGUARD TOTAL STK MKT ETF,25,$275.10,+$1.20,$6877.50',
    )
    .split('\n')
    .filter((line) => !line.includes(',AAPL,'))
    .join('\n');
  await input.setInputFiles({ name: 'Portfolio_Positions.csv', mimeType: 'text/csv', buffer: Buffer.from(later) });
  await app.field('As of').locator('input').fill('2026-09-29');
  await expect(into.locator('.row', { hasText: 'VTI' })).toContainText('20 → 25 shares: buys 5');
  await expect(into.locator('.row', { hasText: 'AAPL' })).toContainText('not in the file: sold');
  await expect(into.locator('.row', { hasText: 'FXAIX' })).toContainText('25.123 shares, the same');
  await app.sheet().getByRole('button', { name: 'Import' }).click();
  await expect(page.locator('.toast')).toHaveText('Imported 2 positions');
  await expect(holdings.locator('.holding-row', { hasText: 'VTI' })).toContainText('25 shares');
  await expect(holdings.locator('.row', { hasText: 'AAPL' })).toContainText('sold');

  // Taxes: the first file's 20 shares were bought on or before that day (when isn't known); the 5 more, that day.
  await holdings.locator('.holding-row', { hasText: 'VTI' }).click();
  const taxes = app
    .sheet()
    .locator('.section')
    .filter({ has: page.locator('.section-title', { hasText: /^Taxes$/ }) });
  const term = (title: string) => taxes.locator('.row').filter({ has: page.locator('.row-title', { hasText: new RegExp(`^${title}$`) }) });
  await expect(term('Term not known yet')).toContainText('20 shares from an import · long-term by Sep 30, 2027 at the latest');
  await expect(term('Short-term')).toContainText('5 shares · long-term Sep 30, 2027');
});

test('portfolio: taxes, what’s worth a look, the market, and where they show up', async ({ app, page }) => {
  // A company that’s been falling all year.
  const ACME: MockTicker = { ticker: 'ACME', name: 'Acme Corp', type: 'Common Stock', exchange: 'NYSE', price: (i) => 100 - 0.15 * i };
  await mockTwelveData(page, [VTI, ACME, SPY]);
  await page.reload();
  await app.importAll();
  await app.settings('Stocks & AI');
  await app.sheet().locator('.row', { hasText: 'Twelve Data' }).click();
  await app.field('API key').locator('input').fill(MOCK_KEY);
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toHaveText('Stock prices on');
  await app.closeSheets();

  const add = async (m: MockTicker, pick: string, amount: number, date: string) => {
    await app
      .sheet()
      .getByRole('button', { name: /^(Add a Stock, ETF or Fund|Add)$/ })
      .first()
      .click();
    await app.field('Ticker').locator('input').fill(m.ticker);
    await app.sheet().locator('.row', { hasText: pick }).click();
    await app.field('Amount').locator('input').fill(String(amount));
    await app.field('Date').locator('input').fill(date);
    await expect(app.sheet()).toContainText('the close on');
    await app.sheet().getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.toast')).toHaveText(`${m.ticker} added`);
  };
  // In a brokerage account: VTI a year and more ago, and again last October; Acme in March. $1,000 of VTI sold in August.
  await addInvestmentAccount(app, 'Brokerage', 'brokerage');
  await add(VTI, 'Vanguard Total Stock Market', 3000, '2025-06-10');
  await add(VTI, 'Vanguard Total Stock Market', 5000, '2025-10-08');
  await add(ACME, 'Acme Corp', 2000, '2026-03-02');
  await app.sheet().locator('.holding-row', { hasText: 'VTI' }).click();
  await app.sheet().getByRole('button', { name: 'Sell', exact: true }).click();
  await app.field('Amount').locator('input').fill('1000');
  await app.field('Date').locator('input').fill('2026-08-03');
  await app.sheet().getByRole('switch', { name: 'Kept in this account as cash' }).click();
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.toast')).toHaveText('Sale of VTI added');
  await app.closeSheets();
  // And Acme in a Roth IRA two weeks ago.
  await addInvestmentAccount(app, 'Roth IRA', 'roth-ira');
  await add(ACME, 'Acme Corp', 100, '2026-09-15');
  await app.closeSheets();

  // The sums, the way the app does them (in today's shares).
  const now = (m: MockTicker) => closeOn(m, '2026-09-28');
  const first = 3000 / closeOn(VTI, '2025-06-10');
  const second = 5000 / closeOn(VTI, '2025-10-08');
  const dividendLot = Math.round(0.9 * (first + second) * 100) / 100 / closeOn(VTI, '2026-03-25');
  const sold = 1000 / closeOn(VTI, '2026-08-03');
  const soldCost = Math.round(300_000 * (sold / first));
  const longGain = Math.round((first - sold) * now(VTI) * 100) - (300_000 - soldCost);
  const secondGain = Math.round(second * now(VTI) * 100) - 500_000;
  const dividendGain = Math.round(dividendLot * now(VTI) * 100) - Math.round(0.9 * (first + second) * 100);
  const acme = Math.round((2000 / closeOn(ACME, '2026-03-02')) * now(ACME) * 100);
  const signed = (c: number) => `${c >= 0 ? '+' : '−'}${wholeMoney(Math.abs(c))}`;

  // Worth a look: VTI's October shares turn long-term in 10 days; Acme is below what it cost, and was bought in the IRA.
  await app.tab('Browse');
  await app.browseCard('Investments').click();
  // Sections on the Investments page, and in a sheet opened from it.
  const titled = (title: string) => ({ has: page.locator('.section-title', { hasText: new RegExp(`^${title}$`) }) });
  const onPage = (title: string) => page.locator('main .section').filter(titled(title));
  const section = (title: string) => app.sheet().locator('.section').filter(titled(title));
  const look = onPage('Worth a look');
  await expect(look.locator('.row').nth(0)).toContainText('VTI turns long-term Oct 9');
  await expect(look.locator('.row').nth(0)).toContainText(
    `The shares bought Oct 8, 2025 in Brokerage: sold from Oct 9 on, their ${wholeMoney(secondGain)} gain is taxed at the lower long-term rate.`,
  );
  await expect(look.locator('.row').nth(1)).toContainText(`ACME is ${wholeMoney(200_000 - acme)} below what you paid`);
  await expect(look.locator('.row').nth(1)).toContainText(
    'In Brokerage, all short-term. A realized loss offsets gains, then up to $3,000 a year of other income. Bought in Roth IRA Sep 15: sold at a loss before Oct 16, it’s a wash sale and the loss can’t be claimed.',
  );
  const fromHigh = Math.round((1 - now(ACME) / closeOn(ACME, '2025-09-29')) * 100);
  await expect(look.locator('.row').nth(2)).toContainText(`ACME is ${fromHigh}% below its high`);
  await expect(look.locator('.row')).toHaveCount(3);

  // The market: the S&P 500 at its high, above its 200-day average.
  const n = DAYS.length;
  const average = 400 + 0.2 * (n - 100.5);
  await expect(onPage('The market')).toContainText(
    `At its highThe S&P 500 is at its high of the last year, and ${Math.round(((400 + 0.2 * (n - 1)) / average - 1) * 100)}% above its average of the last 200 trading days.`,
  );

  // Taxes: the August sale was of the first shares, long-term; what's held now, by term.
  const taxes = onPage('Taxes');
  await expect(taxes.locator('.row', { hasText: 'Sold this year' })).toContainText(`${signed(100_000 - soldCost)} long-term`);
  await expect(taxes.locator('.row', { hasText: 'Dividends this year' })).toContainText(wholeMoney(Math.round(0.9 * (first + second) * 100)));
  const shortGain = secondGain + dividendGain + (acme - 200_000);
  await expect(taxes.locator('.row', { hasText: 'If you sold it all today' })).toContainText(`${signed(shortGain)} short-term · ${signed(longGain)} long-term`);
  await taxes.locator('.row', { hasText: 'If you sold it all today' }).click();
  await expect(section('Turning long-term soon').locator('.row', { hasText: 'VTI · Oct 9, in 10 days' })).toContainText(
    'shares bought Oct 8, 2025 · Brokerage',
  );
  await expect(section('Below what you paid').locator('.row', { hasText: 'ACME · Brokerage' })).toContainText(
    'Bought in Roth IRA Sep 15: a wash sale before Oct 16',
  );
  await app.closeSheets();

  // Up close: VTI's price over the year, and its shares by term.
  await app.tab('Browse');
  await app.browseCard('Investments').click();
  await page.locator('main .holding-row', { hasText: 'VTI' }).click();
  await expect(section('Price').locator('.row', { hasText: 'High, the last year' })).toContainText('Sep 28 · the latest close');
  const term = (title: string) =>
    section('Taxes')
      .locator('.row')
      .filter({ has: page.locator('.row-title', { hasText: new RegExp(`^${title}$`) }) });
  await expect(term('Long-term')).toContainText(signed(longGain));
  await expect(term('Short-term')).toContainText('the first long-term Oct 9');
  await expect(term('Sold this year')).toContainText(`${signed(100_000 - soldCost)} long-term`);
  await app.closeSheets();

  // Today: the shares turning long-term, until Later.
  const todo = await app.todo('VTI turns long-term Oct 9');
  await expect(todo).toContainText(`In Brokerage: sold from then on, its ${wholeMoney(secondGain)} gain is taxed at the lower rate`);
  await todo.getByRole('button', { name: 'Later: VTI turns long-term Oct 9' }).click();
  await expect(page.locator('.todo-row', { hasText: 'VTI turns long-term' })).toHaveCount(0);

  // Year in Review: how the investments did this year, next to the S&P 500.
  await app.tab('Browse');
  await page.locator('.recap-teaser').click();
  const sp = ((closeOn(SPY, '2026-09-28') / closeOn(SPY, '2025-12-31') - 1) * 100).toFixed(1);
  await expect(app.sheet().locator('.recap-card', { hasText: 'Investments' })).toContainText(`this year · the S&P 500: +${sp}%`);
});
