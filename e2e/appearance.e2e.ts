import { expect, test } from './helpers';

test('pick an accent color; it recolors the app and sticks after a reload @smoke', async ({ app, page }) => {
  const tint = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tint').trim());
  const ember = await tint();
  await app.tab('Settings');
  // No support link in this build yet: the Support row says it's coming soon.
  await app.sheet().getByRole('button', { name: /Support Finance Tracker/ }).click();
  await expect(page.getByText('Ways to support are coming soon.')).toBeVisible();
  await app.sheet().getByRole('button', { name: /Accent Color/ }).click();
  await page.getByRole('button', { name: 'Sage', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'green');
  expect(await tint()).not.toBe(ember);
  await expect(app.sheet().locator('.row', { hasText: 'Accent Color' })).toContainText('Sage');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'green');
  // Back to the default.
  await app.tab('Settings');
  await app.sheet().getByRole('button', { name: /Accent Color/ }).click();
  await page.getByRole('button', { name: 'Ember', exact: true }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-accent', /.+/);
  expect(await tint()).toBe(ember);
});
