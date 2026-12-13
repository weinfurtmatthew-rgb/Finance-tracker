import { expect, fixture, test } from './helpers';

/** The file an iPhone Shortcut adds a line to after each Apple Pay payment (no header row, as the Shortcut makes it). */
const FILE = 'wallet-log.csv';

test('the Apple Pay log: each card to its own account, empty amounts left out, and again changes nothing @smoke', async ({ app, page }) => {
  await app.openImport();
  await page.locator('.drop input[type=file]').setInputFiles(fixture(FILE));
  await expect(page.getByText('Review Import')).toBeVisible();
  await expect(app.sheet()).toContainText('Apple Pay log · 2 accounts');
  // Wallet passed nothing (or zero) for two of the lines.
  await expect(app.sheet()).toContainText('2 rows without a date or amount ignored.');
  const routes = app.sheet().locator('.section', { hasText: 'Accounts in this file' });
  await expect(routes).toContainText('Discover it');
  await expect(routes).toContainText('Checking Debit');
  await routes.getByRole('group', { name: 'New account for Discover it' }).locator('select').selectOption('credit');
  await routes.getByRole('group', { name: 'New account for Checking Debit' }).locator('select').selectOption('checking');
  await page.getByRole('button', { name: 'Import 4' }).click();
  await expect(page.getByText('Imported 4 transactions')).toBeVisible();
  await app.closeSheets();

  // Purchases come in as spending, on the card they were made with.
  await app.tab('Activity');
  await expect(app.txnRows('Blue Bottle Coffee')).toContainText('$4.50');
  await expect(app.txnRows('Chipotle').filter({ hasText: '$12.30' })).toHaveCount(1);
  await expect(app.txnRows('Mystery')).toHaveCount(0);
  await expect(app.txnRows('No Amount')).toHaveCount(0);

  // The whole file again (it grows by a line each payment): nothing is added twice, and the cards go where they went.
  await app.openImport();
  await page.locator('.drop input[type=file]').setInputFiles(fixture(FILE));
  await expect(page.getByText('Review Import')).toBeVisible();
  await expect(app.sheet().locator('.route-from', { hasText: 'Discover it' })).toContainText('3 transactions, all imported already');
  await expect(app.sheet().locator('.route-from', { hasText: 'Checking Debit' })).toContainText('1 transaction, all imported already');
});

test('the Apple Pay log with its header row reads the same', async ({ app, page }) => {
  await app.openImport();
  await page.locator('.drop input[type=file]').setInputFiles({
    name: 'Wallet log.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Date,Merchant,Amount,Card\n2026-09-20,"Blue Bottle Coffee",4.50,"Discover it"\n'),
  });
  await expect(page.getByText('Review Import')).toBeVisible();
  // One card: no routing, just the file for one account.
  await expect(app.sheet()).toContainText('Apple Pay log');
  await page.getByRole('button', { name: 'Import 1' }).click();
  await expect(page.getByText('Imported 1 transaction')).toBeVisible();
});

test('a bank file that arrives later doesn’t add a purchase the log already has', async ({ app, page }) => {
  await app.openImport();
  await page.locator('.drop input[type=file]').setInputFiles(fixture(FILE));
  await expect(page.getByText('Review Import')).toBeVisible();
  await app.sheet().getByRole('group', { name: 'New account for Discover it' }).locator('select').selectOption('credit');
  await app.sheet().getByRole('button', { name: /^Import \d+/ }).click();
  await expect(page.getByText(/Imported \d+ transactions?/)).toBeVisible();
  await app.closeSheets();

  // Discover's own file has 75 lines, one of them the Chipotle already logged (the same amount, store and day).
  await app.openImport();
  await page.locator('.drop input[type=file]').setInputFiles(fixture('discover.csv'));
  await expect(page.getByText('Review Import')).toBeVisible();
  await app.field('Account').locator('select').selectOption({ label: 'Discover it' });
  await expect(page.getByRole('button', { name: 'Import 74' })).toBeVisible();
});
