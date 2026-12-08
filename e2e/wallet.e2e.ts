import type { Page } from '@playwright/test';
import { expect, test } from './helpers';

/** A finger on the screen (real touch events, as on a phone). */
async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  return async (from: { x: number; y: number }, to: { x: number; y: number }, steps = 10) => {
    await touch('touchStart', from.x, from.y);
    for (let i = 1; i <= steps; i++) await touch('touchMove', from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
    await touch('touchEnd', to.x, to.y);
  };
}

test('Activity: pull the panel down and your cards fan out like a wallet @smoke', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Activity');
  const drag = await finger(page);
  const hero = page.locator('.activity-hero');
  const panel = page.locator('.activity-panel');
  const grabber = page.getByRole('button', { name: 'Show all cards' });
  await expect(grabber).toHaveAttribute('aria-expanded', 'false');
  const top = (await panel.boundingBox())!.y;
  // Pulled down, the cards fan out (each with its name and balance) and the panel makes room for them.
  await drag({ x: 200, y: top + 120 }, { x: 200, y: top + 230 });
  await expect(hero).toHaveClass(/fanned/);
  await expect(page.getByRole('button', { name: 'Fold the cards away' })).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(async () => (await panel.boundingBox())!.y).toBeGreaterThan(top + 60);
  await expect(page.locator('.stack-card', { hasText: 'New Checking' }).locator('.sc-bal')).toContainText('$');
  // Tapping one shows only its transactions, and the cards fold back with it in front.
  await page.locator('.stack-card', { hasText: 'New Checking' }).click({ position: { x: 150, y: 20 } });
  await expect(hero).not.toHaveClass(/fanned/);
  await expect(page.locator('.stack-card.front')).toContainText('New Checking');
  await expect(page.locator('.stack-card.front')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Filter by account').locator('option:checked')).toHaveText('New Checking');
  // The grabber fans them out too (and folds them away), for a keyboard or VoiceOver.
  await page.getByRole('button', { name: 'Show all cards' }).click();
  await expect(hero).toHaveClass(/fanned/);
  await page.getByRole('button', { name: 'Fold the cards away' }).click();
  await expect(hero).not.toHaveClass(/fanned/);
  // Pushing the panel back up folds them as well.
  await page.getByRole('button', { name: 'Show all cards' }).click();
  await expect(hero).toHaveClass(/fanned/);
  const fannedTop = (await panel.boundingBox())!.y;
  await drag({ x: 200, y: fannedTop + 150 }, { x: 200, y: fannedTop + 20 });
  await expect(hero).not.toHaveClass(/fanned/);
});

test('Activity: swipe the card you’re viewing for the next one or the one before', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Activity');
  const drag = await finger(page);
  const front = page.locator('.stack-card.front');
  const account = page.getByLabel('Filter by account').locator('option:checked');
  // With every account showing, a swipe doesn't move the stack.
  let box = (await front.boundingBox())!;
  await drag({ x: box.x + 280, y: box.y + 30 }, { x: box.x + 40, y: box.y + 32 });
  await expect(front).toContainText('Discover Credit card');
  await expect(account).toHaveText('Accounts');
  // Viewing one card, left brings the next one forward, and the list follows…
  await front.click({ position: { x: 120, y: 16 } });
  await expect(account).toHaveText('Discover Credit card');
  box = (await front.boundingBox())!;
  await drag({ x: box.x + 280, y: box.y + 30 }, { x: box.x + 40, y: box.y + 32 });
  await expect(front).toContainText('New Checking');
  await expect(account).toHaveText('New Checking');
  // …past the last one it bounces back…
  box = (await front.boundingBox())!;
  await drag({ x: box.x + 280, y: box.y + 30 }, { x: box.x + 40, y: box.y + 32 });
  await expect(front).toContainText('New Checking');
  // …and right goes back.
  box = (await front.boundingBox())!;
  await drag({ x: box.x + 40, y: box.y + 30 }, { x: box.x + 290, y: box.y + 32 });
  await expect(front).toContainText('Discover Credit card');
  await expect(account).toHaveText('Discover Credit card');
  // The arrow keys do the same.
  await front.focus();
  await page.keyboard.press('ArrowRight');
  await expect(front).toContainText('New Checking');
});

test('Activity: scrolling, the list slides up over the colored top, and a slim bar of it stays', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Activity');
  const hero = page.locator('.activity-hero');
  const bar = page.locator('.activity-bar');
  await expect(bar).toHaveCSS('opacity', '0');
  await page.evaluate(() => window.scrollTo(0, 200));
  // The colored top stays where it is, dimming as the panel covers it.
  await expect.poll(async () => Math.round((await hero.boundingBox())!.y)).toBe(0);
  await expect.poll(() => hero.evaluate((h) => Number(h.style.getPropertyValue('--covered')))).toBeGreaterThan(0.2);
  await expect(bar).toHaveCSS('opacity', '0');
  // Covered, the slim bar stays: Activity and the month, and a tap goes back to the top.
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(bar).toHaveCSS('opacity', '1');
  await expect(bar).toContainText('Activity · September 2026');
  await bar.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(bar).toHaveCSS('opacity', '0');
});
