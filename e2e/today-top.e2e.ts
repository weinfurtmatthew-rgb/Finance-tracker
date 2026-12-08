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

test('Today: its figures take turns on their own, and you can swipe between them @smoke', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Today');
  const slides = page.locator('.today-hero .hs-slide');
  const track = page.locator('.today-hero .hs-track');
  const showing = () => track.evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));
  // What's left to spend first, then net worth as Net Worth shows it (investments too, once there are holdings).
  await expect(slides).toHaveCount(2);
  await expect(slides.nth(0)).toContainText(/Left to spend in|Over by, in/);
  await expect(slides.nth(1)).toContainText('Net worth');
  await expect(slides.nth(1)).toContainText(/[▲▼] \$[\d,]+ \(.*%\) since Aug 31/);
  await expect(slides.nth(1)).toContainText('accounts');
  // Every few seconds the next one slides in.
  await expect.poll(showing, { timeout: 9000 }).toBe(1);
  // A dot shows one, and it holds there for a while.
  const dots = page.locator('.today-hero .hs-dots button');
  await dots.first().click();
  await expect.poll(showing).toBe(0);
  await expect(dots.first()).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(6000);
  expect(await showing()).toBe(0);
  // A swipe goes to the next one.
  const drag = await finger(page);
  const box = (await track.boundingBox())!;
  await drag({ x: box.x + box.width - 20, y: box.y + 50 }, { x: box.x + 20, y: box.y + 50 }, 8);
  await expect.poll(showing).toBe(1);
  await expect(dots.nth(1)).toHaveAttribute('aria-current', 'true');
  // Each opens its page.
  await slides.nth(1).getByRole('button').click();
  await expect(page.getByRole('heading', { name: 'Net Worth', level: 1 })).toBeVisible();
});

test('Today: pull the top down for the month’s spending against last month and the budget', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Today');
  const hero = page.locator('.today-hero');
  const show = page.getByRole('button', { name: 'Show the spending lines' });
  await expect(show).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.today-lines')).toHaveAttribute('aria-hidden', 'true');
  // At the top of the page (tapping Today again scrolls back up), pulled down: the lines, this month as it adds up against last month and the usual month (no budgets yet).
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  const drag = await finger(page);
  const bars = (await page.locator('.day-bars').boundingBox())!;
  await drag({ x: 200, y: bars.y + 20 }, { x: 200, y: bars.y + 170 });
  await expect(hero).toHaveClass(/lines-open/);
  const lines = page.locator('.spend-lines');
  await expect(lines.locator('.sl-this')).toHaveCount(1);
  await expect(lines.locator('.sl-last')).toHaveCount(1);
  await expect(lines.locator('.sl-budget')).toHaveCount(1);
  await expect(lines.locator('.sl-readout')).toContainText(/Sep \d+ · today/);
  await expect(lines.locator('.sl-readout')).toContainText(/\$[\d,]+ this month · \$[\d,]+ in Aug/);
  await expect(lines.locator('.sl-legend')).toContainText(/Usual month \$[\d,]+/);
  // Touching the chart reads another day.
  const svg = (await lines.locator('.sl-svg').boundingBox())!;
  await page.mouse.move(svg.x + 30, svg.y + svg.height / 2);
  await expect(lines.locator('.sl-readout')).not.toContainText('today');
  // Pushed back up (anywhere on the top), they go; the grabber shows and hides them too.
  await drag({ x: 200, y: bars.y + 60 }, { x: 200, y: bars.y - 140 });
  await expect(hero).not.toHaveClass(/lines-open/);
  await show.click();
  await expect(hero).toHaveClass(/lines-open/);
  await page.getByRole('button', { name: 'Hide the spending lines' }).click();
  await expect(hero).not.toHaveClass(/lines-open/);
});

test('with Reduce Motion, Today’s figures stay put until you swipe', async ({ app, page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await app.importAll();
  await app.tab('Today');
  await page.waitForTimeout(6500);
  expect(await page.locator('.today-hero .hs-track').evaluate((el) => el.scrollLeft)).toBe(0);
});
