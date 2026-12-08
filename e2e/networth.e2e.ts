import { expect, test } from './helpers';

test('net worth with an investment, a car and a savings goal @smoke', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Net Worth');
  for (const [name, type, value] of [['Honda Civic', 'vehicle', '18500'], ['Fidelity Brokerage', 'brokerage', '42000']]) {
    await page.getByRole('button', { name: 'Add account' }).first().click();
    await app.sheet().getByPlaceholder('e.g. Discover It').fill(name);
    await app.field('Type').locator('select').selectOption(type);
    await app.field('Value').locator('input').fill(value);
    await app.sheet().getByRole('button', { name: 'Save', exact: true }).click();
  }
  await expect(page.locator('button.row', { hasText: 'Fidelity Brokerage' })).toContainText('$42,000.00');
  await page.getByRole('button', { name: 'Add a savings goal' }).click();
  await page.getByPlaceholder('e.g. Emergency fund').fill('Emergency fund');
  await app.field('Target').locator('input').fill('5000');
  await app.field('Account').locator('select').selectOption({ label: 'High-Yield Savings' });
  await page.locator('.sheet .toggle-row input').check();
  await page.locator('.sheet input[type=date]').fill('2027-06-30');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('.goal-row')).toContainText('Emergency fund');
  await app.tab('Spending');
  await expect(page.locator('.stat').nth(2)).toContainText('Net worth');
});

test('a card APR and minimum can be saved on the account', async ({ app, page }) => {
  await app.importFile('discover.csv');
  await app.closeSheets();
  await app.tab('Net Worth');
  await page.locator('.pay-card', { hasText: /Discover/ }).first().click();
  await app.sheet().getByRole('button', { name: 'Edit', exact: true }).click();
  await app.field('APR').locator('input').fill('24.99');
  await app.field('Minimum').locator('input').fill('40');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  // Back on the account's page: open the editor again.
  await app.sheet().getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(app.field('APR').locator('input')).toHaveValue('24.99');
});

test('cards: credit in your accent, debit in black, the last 4 digits, a network and a color @smoke', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Net Worth');
  const cards = page.locator('.cards-section .pay-card');
  // Credit cards first, then checking accounts' debit cards; savings stays a row.
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText('Discover Credit card');
  await expect(cards.nth(0)).toHaveAttribute('data-finish', 'accent');
  await expect(cards.nth(0)).toContainText('DISCOVER');
  await expect(cards.nth(1)).toContainText('New Checking');
  await expect(cards.nth(1)).toContainText('Debit');
  await expect(cards.nth(1)).toHaveAttribute('data-finish', 'midnight');
  await expect(page.locator('.section', { hasText: 'Cash' }).locator('.row', { hasText: 'High-Yield Savings' })).toBeVisible();

  // Only the last 4 digits are ever kept; the network is picked once.
  await cards.nth(1).click();
  await app.sheet().getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(app.field('Last 4 digits').locator('input')).toHaveAttribute('maxlength', '4');
  await app.field('Last 4 digits').locator('input').fill('4821');
  await app.field('Network').locator('select').selectOption('visa');
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  const big = app.sheet().locator('.pay-card.big');
  await expect(big).toContainText('4821');
  await expect(big).toContainText('VISA');
  await expect(big).toHaveAttribute('aria-label', /^New Checking, Visa debit card ending in 4821, \$[\d,]+\.\d\d balance$/);
  // Its color, on its page.
  const titanium = app.sheet().getByRole('radio', { name: 'Titanium' });
  await titanium.click();
  await expect(titanium).toHaveAttribute('aria-checked', 'true');
  await expect(big).toHaveAttribute('data-finish', 'titanium');
  await app.closeSheets();
  await expect(cards.nth(1)).toHaveAttribute('data-finish', 'titanium');
  await expect(cards.nth(1)).toContainText('4821');
});
