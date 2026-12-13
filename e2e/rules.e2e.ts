import { expect, test } from './helpers';

test('after you put a store in one category a few times, Today suggests a rule for the rest', async ({ app, page }) => {
  await app.importFile('discover.csv');
  await app.closeSheets();
  await app.tab('Activity');
  // Three times by hand, each just that one line: the rest are still the app's guess.
  for (let i = 0; i < 3; i++) {
    await app.txnRows('Chipotle').nth(i).click();
    await app.field('Category').locator('select').selectOption('shopping');
    await page.getByRole('switch', { name: /^Also change/ }).uncheck();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await expect(page.locator('.sheet')).toHaveCount(0);
  }

  const todo = await app.todo('Make a rule for Chipotle');
  await expect(todo).toContainText(/You’ve chosen Shopping 3 times\. \d+ more lines follow/);
  const more = Number(/(\d+) more lines follow/.exec(await todo.innerText())![1]);
  expect(more).toBeGreaterThan(3);
  await todo.click();
  // The rule is drafted for you: its text, its category, and that it moves the others too.
  await expect(app.field('Text').locator('input')).toHaveValue('chipotle');
  await expect(app.field('Category').locator('select')).toHaveValue('shopping');
  await expect(app.sheet().getByRole('switch', { name: 'Also update existing transactions' })).toBeChecked();
  await app.sheet().getByRole('button', { name: 'Save' }).click();
  // The three you chose and the ones it said would follow.
  await expect(page.getByText(`Rule saved · ${more + 3} transactions updated`)).toBeVisible();
  await app.closeSheets();

  // Done: it's no longer offered, and every Chipotle line is in the category.
  await expect(page.locator('.todo-row', { hasText: 'Make a rule for' })).toHaveCount(0);
  await app.tab('Activity');
  await expect(app.txnRows('Chipotle').filter({ hasText: 'Shopping' })).toHaveCount(await app.txnRows('Chipotle').count());
});

test('Later hides the suggestion, and Rules still lists it', async ({ app, page }) => {
  await app.importFile('discover.csv');
  await app.closeSheets();
  await app.tab('Activity');
  for (let i = 0; i < 3; i++) {
    await app.txnRows('Chipotle').nth(i).click();
    await app.field('Category').locator('select').selectOption('shopping');
    await page.getByRole('switch', { name: /^Also change/ }).uncheck();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.sheet')).toHaveCount(0);
  }
  const todo = await app.todo('Make a rule for Chipotle');
  await todo.getByRole('button', { name: /^Later/ }).click();
  await expect(page.locator('.todo-row', { hasText: 'Make a rule for' })).toHaveCount(0);
  await app.settings('Categories & Rules');
  await app.sheet().getByRole('button', { name: /Rules/ }).first().click();
  const suggested = app.sheet().locator('.section', { hasText: 'Suggested' });
  await expect(suggested).toContainText('“chipotle”');
  await expect(suggested).toContainText('you chose it 3 times');
});

test('a store you’ve put in two categories yourself gets no suggestion', async ({ app, page }) => {
  await app.importFile('discover.csv');
  await app.closeSheets();
  await app.tab('Activity');
  for (const [i, category] of ['shopping', 'shopping', 'shopping', 'groceries'].entries()) {
    await app.txnRows('Chipotle').nth(i).click();
    await app.field('Category').locator('select').selectOption(category);
    await page.getByRole('switch', { name: /^Also change/ }).uncheck();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.locator('.sheet')).toHaveCount(0);
  }
  await app.tab('Today');
  await expect(page.locator('.todo-row', { hasText: 'Make a rule for' })).toHaveCount(0);
});
