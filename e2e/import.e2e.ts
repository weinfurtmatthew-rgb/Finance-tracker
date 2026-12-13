import { expect, fixture, test } from './helpers';

test('imports checking, card and savings files @smoke', async ({ app, page }) => {
  expect(await app.importFile('checking.csv', { type: 'checking' })).toContain('Imported 31 transactions');
  await app.closeSheets();
  expect(await app.importFile('discover.csv')).toContain('Imported 75 transactions');
  await app.closeSheets();
  await app.tab('Activity');
  // Paying the card from checking is a card payment on both sides, not spending or income.
  await expect(app.txnRows('Discover E-Payment').first()).toContainText('Credit Card Payment');
  await expect(app.txnRows('Internet Payment').first()).toContainText('Credit Card Payment');
  await expect(app.txnRows('Netflix').first()).toContainText('Subscriptions');
  await app.tab('Spending');
  await expect(page.locator('.stat').first()).toContainText('Spent');
});

test('re-importing the same file skips every duplicate', async ({ app, page }) => {
  await app.importFile('checking.csv', { type: 'checking' });
  await app.closeSheets();
  await app.openImport();
  await page.locator('.drop input[type=file]').setInputFiles(fixture('checking.csv'));
  await expect(page.getByText('Preview · 0 new')).toBeVisible();
});

test('an OFX/QFX file sets the balance too', async ({ app, page }) => {
  await page.getByRole('button', { name: /Import a Bank File/ }).click();
  await page.locator('.drop input[type=file]').setInputFiles(fixture('citizens.qfx'));
  await expect(page.getByText(/Set balance to \$5,321.40/)).toBeVisible();
  await page.getByRole('button', { name: /^Import 3/ }).click();
  await expect(page.getByText(/Imported 3 transactions/)).toBeVisible();
  await app.closeSheets();
  await app.tab('Net Worth');
  await expect(page.locator('.pay-card', { hasText: 'Citizens' })).toContainText('$5,321.40');
});

test('fixing a category updates the same payee and teaches future imports', async ({ app, page }) => {
  await app.importFile('discover.csv');
  await app.closeSheets();
  await app.importFile('card2.csv');
  await app.closeSheets();
  await app.tab('Activity');
  await expect(app.txnRows('Green Leaf Market')).toHaveCount(2);
  await app.txnRows('Green Leaf Market').first().click();
  await app.field('Category').locator('select').selectOption('groceries');
  await expect(page.getByText('Also change 1 other Green Leaf Market transaction')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved · 1 more updated')).toBeVisible();
  await expect(app.txnRows('Green Leaf Market').filter({ hasText: 'Groceries' })).toHaveCount(2);
  // The next file from the same store (including a refund) follows your choice.
  await app.tab('Today');
  await app.importFile('card3.csv');
  await app.closeSheets();
  await app.tab('Activity');
  await expect(app.txnRows('Green Leaf Market').filter({ hasText: 'Groceries' })).toHaveCount(4);
  // Unknown money coming back on a card isn't income.
  await expect(app.txnRows('Mystery LLC')).not.toContainText('Income');
});

test('adding a transaction by hand', async ({ app, page }) => {
  await app.importFile('checking.csv', { type: 'checking' });
  await app.closeSheets();
  await app.tab('Activity');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await page.getByLabel('Amount').fill('12.34');
  await page.getByPlaceholder('Who was it?').fill('Farmers Market');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Transaction added')).toBeVisible();
  await expect(app.txnRows('Farmers Market')).toContainText('−$12.34');
});

test('several files at once: each goes where it belongs, one after another', async ({ app, page }) => {
  await app.openImport();
  await page.locator('.drop input[type=file]').setInputFiles([fixture('checking.csv'), fixture('discover.csv')]);
  await expect(page.getByText('Review Import')).toBeVisible();
  await expect(app.sheet().locator('.row-title', { hasText: '1 of 2 · checking.csv' })).toBeVisible();
  await app.field('Type').locator('select').selectOption('checking');
  await page.getByRole('button', { name: /^Import \d+/ }).click();
  await expect(page.getByText('Imported 31 transactions')).toBeVisible();
  // The next one is a tap away: no going back to choose it.
  await page.getByRole('button', { name: 'Next File: discover.csv (1 left)' }).click();
  await expect(app.sheet().locator('.row-title', { hasText: '2 of 2 · discover.csv' })).toBeVisible();
  await page.getByRole('button', { name: /^Import \d+/ }).click();
  await expect(page.getByText('Imported 75 transactions')).toBeVisible();
  await expect(page.getByRole('button', { name: /Next File/ })).toHaveCount(0);
  await app.closeSheets();
  await app.tab('Net Worth');
  await expect(page.locator('.pay-card, .row').filter({ hasText: 'Discover' }).first()).toBeVisible();
});

test('Today asks for an import once accounts you import regularly have gone quiet @smoke', async ({ app, page }) => {
  await app.importAll();
  // Right after importing, nothing is due.
  await app.tab('Today');
  await expect(page.locator('.todo-row', { hasText: /^Import / })).toHaveCount(0);
  // Two weeks on, all three are.
  await page.clock.setFixedTime(new Date('2026-10-13T12:00:00'));
  await page.reload();
  const todo = await app.todo('Import 3 accounts');
  await expect(todo).toContainText('the longest, 14 days ago');
  // Later hides it for a few days.
  await todo.getByRole('button', { name: /^Later/ }).click();
  await expect(page.locator('.todo-row', { hasText: /^Import / })).toHaveCount(0);
});

test('with one account quiet, its reminder opens the import for that account', async ({ app, page }) => {
  await app.importFile('discover.csv');
  await app.closeSheets();
  await page.clock.setFixedTime(new Date('2026-10-13T12:00:00'));
  await page.reload();
  const todo = await app.todo(/^Import Discover/);
  await expect(todo).toContainText('Last imported 14 days ago');
  await todo.click();
  // Opened for one account, it takes one file (otherwise several can be picked together).
  await expect(app.sheet().locator('.drop input[type=file]')).not.toHaveAttribute('multiple', '');
  await app.sheet().locator('.drop input[type=file]').setInputFiles(fixture('discover.csv'));
  // Straight to its account: the same lines are already there.
  await expect(page.getByText('Preview · 0 new')).toBeVisible();
});
