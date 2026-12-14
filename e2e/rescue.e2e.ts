import { readFileSync } from 'node:fs';
import { test as base } from '@playwright/test';
import { App, TODAY, expect, test } from './helpers';

/** Saved transactions missing fields, written straight to the database (as an older version or an odd file might leave them). */
async function addBrokenLines(page: import('@playwright/test').Page) {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((r) => {
      const q = indexedDB.open('finance-tracker');
      q.onsuccess = () => r(q.result);
    });
    const tx = db.transaction(['accounts', 'transactions'], 'readwrite');
    tx.objectStore('accounts').put({ id: 'broken', name: 'Old Checking', type: 'checking', institution: '', openingBalance: 0, archived: false, createdAt: 1 });
    const line = (id: string, patch: object) => ({ id, accountId: 'broken', date: '2026-09-20', amount: -500, description: 'COFFEE SHOP', payee: 'Coffee Shop', categoryId: 'dining', categorySource: 'user', notes: '', source: 'csv', createdAt: Date.now(), ...patch });
    for (let i = 0; i < 3; i++) tx.objectStore('transactions').put(line(`ok${i}`, {}));
    tx.objectStore('transactions').put(line('no-payee', { payee: undefined }));
    tx.objectStore('transactions').put(line('null-payee', { payee: null }));
    tx.objectStore('transactions').put(line('no-description', { description: undefined }));
    tx.objectStore('transactions').put(line('no-notes-or-category', { notes: undefined, categoryId: undefined }));
    await new Promise((r) => (tx.oncomplete = r));
    db.close();
  });
}

test('saved lines with a missing name, description or category don’t blank the app @smoke', async ({ app, page }) => {
  await app.importFile('checking.csv', { type: 'checking' });
  await app.closeSheets();
  await addBrokenLines(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  // They show up like any other line, filled in from what they have.
  await app.tab('Activity');
  await expect(app.txnRows('Coffee Shop').first()).toBeVisible();
  await app.tab('Browse');
  await expect(page.getByRole('heading', { name: 'Browse', level: 1 })).toBeVisible();
});

// Its own setup: a crash is the point here, so the usual "no errors" check doesn't apply.
base('when something breaks, a screen says so and saves a backup instead of a blank page', async ({ page }) => {
  await page.clock.setFixedTime(TODAY);
  // Breaks drawing the app, but only once asked to (so the data can go in first).
  await page.addInitScript(() => {
    if (localStorage.getItem('test-crash')) {
      window.matchMedia = () => {
        throw new Error('Test crash');
      };
    }
  });
  await page.goto('./');
  await page.getByRole('button', { name: 'Skip' }).click();
  const app = new App(page);
  await app.importFile('checking.csv', { type: 'checking' });
  await app.closeSheets();

  await page.evaluate(() => localStorage.setItem('test-crash', '1'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('alert')).toContainText('Test crash');

  // The backup has everything: the 31 lines imported above.
  const save = page.getByRole('button', { name: 'Save a Backup of Your Data' });
  await expect(save).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  expect(download.suggestedFilename()).toMatch(/^finance-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(readFileSync((await download.path())!, 'utf8')) as { format: string; data: { transactions: unknown[] } };
  expect(backup.format).toBe('finance-tracker-backup');
  expect(backup.data.transactions).toHaveLength(31);
  await expect(page.getByRole('button', { name: 'Backup Saved ✓' })).toBeVisible();

  // Once it's fixed, Try Again brings the app back with the data.
  await page.evaluate(() => localStorage.removeItem('test-crash'));
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
});
