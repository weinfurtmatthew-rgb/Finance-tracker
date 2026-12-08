import type { Locator, Page } from '@playwright/test';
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

/** Once what's moving on it has come to rest: the screen rising in, or the cards fanning out or folding. */
const still = (el: Locator) => el.evaluate((node) => Promise.allSettled(node.getAnimations().map((a) => a.finished)));

test('Activity: pull the panel down and your cards fan out like a wallet @smoke', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Activity');
  const drag = await finger(page);
  const hero = page.locator('.activity-hero');
  const panel = page.locator('.activity-panel');
  const grabber = page.getByRole('button', { name: 'Show all cards' });
  await expect(grabber).toHaveAttribute('aria-expanded', 'false');
  await still(panel);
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
  // Fanned out, the cards fit the screen: the panel stays in sight above the tab bar, and pushing it back up folds them.
  await page.getByRole('button', { name: 'Show all cards' }).click();
  await expect(hero).toHaveClass(/fanned/);
  await still(hero);
  const fannedTop = (await panel.boundingBox())!.y;
  expect(fannedTop).toBeGreaterThan(top + 60);
  expect(fannedTop).toBeLessThan((await page.locator('.tabbar').boundingBox())!.y - 80);
  await drag({ x: 200, y: fannedTop + 30 }, { x: 200, y: fannedTop - 100 });
  await expect(hero).not.toHaveClass(/fanned/);
  await still(hero);
  expect((await panel.boundingBox())!.y).toBeCloseTo(top, 0);
});

test('Activity: fanned out or folded further down the page, the colored top stays where it is', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Activity');
  const drag = await finger(page);
  const hero = page.locator('.activity-hero');
  const panel = page.locator('.activity-panel');
  const heroTop = async () => Math.round((await hero.boundingBox())!.y);
  const scrollTo = (y: number) => page.evaluate((to) => window.scrollTo(0, to), y);
  await expect.poll(heroTop).toBe(0);
  // Fanned out, it scrolls with the page (the cards can run past the screen)…
  await page.getByRole('button', { name: 'Show all cards' }).click();
  await expect(hero).toHaveClass(/fanned/);
  await still(hero);
  await scrollTo(150);
  await expect.poll(heroTop).toBe(-150);
  // …and pushed up from there, the panel folds them without the colored top dropping back over it.
  let at = (await panel.boundingBox())!.y;
  await drag({ x: 200, y: at + 30 }, { x: 200, y: at - 100 });
  await expect(hero).not.toHaveClass(/fanned/);
  await still(hero);
  expect(await heroTop()).toBe(-150);
  // Back at the top it's pinned again: the list slides over it.
  await scrollTo(0);
  await expect(hero).toHaveCSS('position', 'sticky');
  await scrollTo(150);
  await expect.poll(heroTop).toBe(0);
  // From there, the grabber goes back to the top as the cards fan out, and the colored top never moves.
  await page.evaluate(() => {
    const h = document.querySelector('.activity-hero')!;
    const tops: number[] = [];
    Object.assign(window, { heroTops: tops });
    const t0 = performance.now();
    const frame = () => {
      tops.push(Math.round(h.getBoundingClientRect().top));
      if (performance.now() - t0 < 1200) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await page.getByRole('button', { name: 'Show all cards' }).click();
  await expect(hero).toHaveClass(/fanned/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.waitForTimeout(1300);
  const tops = await page.evaluate(() => (window as unknown as { heroTops: number[] }).heroTops);
  expect(Math.min(...tops)).toBe(0);
  expect(Math.max(...tops)).toBe(0);
  at = (await panel.boundingBox())!.y;
  expect(at).toBeGreaterThan(300);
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
  // Brought into view, a card in the pinned top keeps the page at the top, rather than the list sliding over it.
  for (const block of ['start', 'center', 'end'] as const) {
    await page.locator('.stack-card.front').evaluate((card, b) => card.scrollIntoView({ block: b }), block);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
  // Reached by keyboard while the list covers it, the colored top comes back into view.
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect(bar).toHaveCSS('opacity', '1');
  await bar.focus();
  await page.keyboard.press('Tab');
  await expect(hero.getByRole('button', { name: 'Settings' })).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});
