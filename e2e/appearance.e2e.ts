import { expect, test } from './helpers';

test('pick an accent color; it recolors the app and sticks after a reload @smoke', async ({ app, page }) => {
  const tint = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tint').trim());
  const ember = await tint();
  // No support link in this build yet: the Support row (Settings → About) says it's coming soon.
  await app.settings('About');
  await app.sheet().getByRole('button', { name: /Support Finance Tracker/ }).click();
  await expect(page.getByText('Ways to support are coming soon.')).toBeVisible();
  // Settings → Appearance: six tiles, Ember picked to start, with a preview in the accent.
  await app.settings('Appearance');
  const option = (name: string) => app.sheet().getByRole('radio', { name, exact: true });
  await expect(app.sheet().getByRole('radio')).toHaveCount(6);
  await expect(option('Ember')).toHaveAttribute('aria-checked', 'true');
  await expect(app.sheet().locator('.accent-preview')).toContainText('Net worth');
  await option('Sage').click();
  await expect(option('Sage')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'green');
  expect(await tint()).not.toBe(ember);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'green');
  // Back to the default.
  await app.settings('Appearance');
  await expect(option('Sage')).toHaveAttribute('aria-checked', 'true');
  await option('Ember').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-accent', /.+/);
  expect(await tint()).toBe(ember);
});
