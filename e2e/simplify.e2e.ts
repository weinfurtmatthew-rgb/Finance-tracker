import { expect, test } from './helpers';

test('Today: what is left, four quick actions, and one short To do list', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Today');
  // Short: the month's number and readiness first, then what you do most.
  await expect(page.locator('.today-hero .left-tile')).toContainText(/Left to spend in|Over by, in/);
  await expect(page.locator('.today-hero .readiness-tile')).toContainText('of 10');
  await expect(page.locator('.quick-actions button')).toHaveCount(4);
  for (const name of ['Add transaction', 'Import a file', 'Ask a question', 'Morning summary']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Morning summary', exact: true }).click();
  await expect(app.sheet()).toBeVisible();
  await app.closeSheets();
  // Money on hand is on Net Worth and recent transactions on Activity.
  await expect(page.locator('.on-hand')).toHaveCount(0);
  await expect(page.locator('.section', { hasText: 'Recent' })).toHaveCount(0);
  // Three to-dos at a time, the rest a tap away.
  const todos = page.locator('.todo-row');
  await expect(todos).toHaveCount(3);
  await expect(todos.first()).toContainText('Back up your data');
  await page.locator('.todo-more').click();
  await expect.poll(() => todos.count()).toBeGreaterThan(3);
  // Monthly things live in Browse now.
  await expect(page.locator('.health-teaser, .recap-teaser')).toHaveCount(0);
});

test('Browse: grouped, as a list or as tiles, and it remembers', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Browse');
  for (const group of ['Money', 'Plan & Look Back', 'People & Trips']) await expect(page.getByRole('heading', { name: group })).toBeVisible();
  await expect(page.locator('.browse-row')).toHaveCount(11);
  await expect(app.browseCard('Credit Score')).toHaveCount(1);
  await expect(app.browseCard('Portfolio')).toHaveCount(1);
  await expect(app.browseCard('Categories')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show as tiles' }).click();
  await expect(page.locator('.browse-card')).toHaveCount(11);
  await page.reload();
  await app.tab('Browse');
  await expect(page.locator('.browse-card')).toHaveCount(11);
  await expect(page.getByRole('button', { name: 'Show as a list' })).toBeVisible();
  // Money owed to you is part of People.
  await app.browseCard('People').click();
  await expect(app.sheet().getByRole('button', { name: 'Owed to You' })).toBeVisible();
});

test('Settings: setup only, a short list with Backup first', async ({ app }) => {
  await app.tab('Settings');
  // Each part opens its own page; erasing everything is apart, at the end.
  await expect(app.sheet().locator('.settings-link')).toHaveText([
    'Backup & Restore',
    'Security',
    'Appearance',
    'Bills & Subscriptions',
    'Categories & Rules',
    'Imports',
    'Stocks & AI',
    'About',
    'Erase All Data',
  ]);
  for (const gone of ['Trips & Tags', 'People', 'Owed to You']) await expect(app.sheet().getByText(gone, { exact: true })).toHaveCount(0);
  await app.sheet().getByRole('button', { name: 'Backup & Restore', exact: true }).click();
  await expect(app.sheet().getByRole('button', { name: 'Backup Reminder' })).toBeVisible();
  await app.sheet().getByRole('button', { name: 'Done', exact: true }).click();
  await expect(app.sheet().getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
});
