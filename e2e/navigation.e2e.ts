import { expect, test } from './helpers';

test('Browse opens every part of the app, and pinned cards come first @smoke', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Browse');
  // Net Worth, Spending, Money Health and Year in Review (its own wide card) are pinned to start with.
  await expect(page.locator('.browse-pin')).toHaveText([/Net Worth/, /Spending/, /Money Health/]);
  await expect(page.locator('.browse-pin-wide .recap-teaser')).toBeVisible();

  // Unpin Spending, pin Bills.
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await app.browseCard('Spending').click();
  await app.browseCard('Bills & Subscriptions').click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.browse-pin')).toHaveText([/Net Worth/, /Money Health/, /Bills & Subscriptions/]);

  // A Browse screen shows Browse lit and a way back.
  await app.browseCard('Net Worth').click();
  await expect(page.getByRole('heading', { name: 'Net Worth', level: 1 })).toBeVisible();
  await expect(page.locator('.tabbar button', { hasText: 'Browse' })).toHaveAttribute('aria-current', 'page');
  await page.locator('.back-pill').click();
  await expect(page.getByRole('heading', { name: 'Browse', level: 1 })).toBeVisible();
  // Investments, Credit Score and Plan are pages too, not sheets.
  for (const name of ['Investments', 'Credit Score', 'Plan']) {
    await app.browseCard(name).click();
    await expect(page.locator('main').getByRole('heading', { name, level: 1 })).toBeVisible();
    await expect(page.locator('.sheet')).toHaveCount(0);
    await page.locator('.back-pill').click();
    await expect(page.getByRole('heading', { name: 'Browse', level: 1 })).toBeVisible();
  }

  // Settings is behind the profile button.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await expect(app.sheet().getByRole('heading', { name: 'Settings' })).toBeVisible();
});

test('search: top hit, results, questions answered in place, recents, back', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Activity');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const box = page.getByLabel('Search or ask');
  await expect(box).toBeFocused();
  await expect(page.locator('.search-chips .chip').first()).toBeVisible();
  await box.fill('coffee');
  await expect(page.locator('.top-hit')).toContainText('Coffee');
  await expect(page.locator('.top-hit')).toContainText('this month');
  await expect(app.txnRows().first()).toBeVisible();
  // A plain search goes to Recent when you press return.
  await box.press('Enter');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.locator('.section', { hasText: 'Recent' }).locator('.row', { hasText: 'coffee' })).toBeVisible();
  // A question is answered right on the page.
  await box.fill('what are my subscriptions');
  await expect(page.locator('.search-ask')).toContainText('press return');
  await box.press('Enter');
  await expect(page.locator('.answer-card')).toContainText('what are my subscriptions');
  await expect(page.locator('.answer-card .answer-headline')).toBeVisible();
  await expect(box).toHaveValue('');
  // An example question works the same way.
  await page.locator('.row', { hasText: 'Where did my money go this month?' }).click();
  await expect(page.locator('.answer-card')).toHaveCount(2);
  // The round button goes back where you were.
  await page.getByRole('button', { name: 'Back to Activity' }).click();
  await expect(page.getByRole('heading', { name: 'Activity', level: 1 })).toBeVisible();
});

test('Today: the day in money, Spend Readiness, pace and bills @smoke', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Today');
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
  await expect(page.locator('.day-summary')).toContainText(/pace|early in September/);
  // The readiness tile opens what the score is made of.
  const tile = page.locator('.readiness-tile');
  await expect(tile).toHaveAttribute('aria-label', /Spend Readiness \d+ out of 10, (Go For It|On Track|Pace Yourself|Hold Off)/);
  await tile.click();
  await expect(app.sheet().locator('.factor-row')).toHaveCount(4);
  await expect(app.sheet()).toContainText('Bills before payday');
  await app.closeSheets();
  // With a few months of history, the month is measured against the usual.
  await expect(page.locator('.left-tile')).toContainText('usual');
  await expect(page.locator('.day-summary')).toContainText(/under pace|over pace|on pace/);
});

test('Money Health scores seven parts, pinned in Browse @smoke', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Browse');
  const pin = page.locator('.browse-pin', { hasText: 'Money Health' });
  await expect(pin).toContainText(/Great|Good|Fair|Needs work/);
  await pin.click();
  await expect(page.getByRole('heading', { name: 'Money Health', level: 1 })).toBeVisible();
  await expect(page.locator('.pillar')).toHaveCount(7);
  await expect(page.locator('.pillar', { hasText: 'Credit' })).toContainText('No credit score or card limits added');
  await expect(page.locator('.pillar', { hasText: 'Cash cushion' })).toContainText('months of spending in cash');
  await app.tab('Browse');
  await page.getByRole('button', { name: 'Show as tiles' }).click();
  await expect(app.browseCard('Money Health')).toContainText(/\d+ · (Great|Good|Fair|Needs work)/);
});

test('a page from Browse opens at once, even where frames wait for the slide to start', async ({ app, page }) => {
  await app.importAll();
  // Like Safari: while a view transition's update runs, the page isn't drawn and no animation frames
  // come. Pages from Browse once waited on two frames there, so they hung until the transition gave up.
  await page.evaluate(() => {
    const doc = document as unknown as { startViewTransition?: (cb: () => Promise<void>) => { updateCallbackDone: Promise<void> } };
    const start = doc.startViewTransition?.bind(doc);
    if (!start) return;
    const w = window as unknown as { updated?: Promise<number> };
    doc.startViewTransition = (cb) => {
      const raf = window.requestAnimationFrame;
      const held: FrameRequestCallback[] = [];
      window.requestAnimationFrame = (f) => (held.push(f), 0);
      const t0 = performance.now();
      const vt = start(async () => {
        try {
          await cb();
        } finally {
          window.requestAnimationFrame = raf;
          held.forEach((f) => raf(f));
        }
      });
      w.updated = vt.updateCallbackDone.then(() => performance.now() - t0);
      return vt;
    };
  });
  await app.tab('Browse');
  await app.browseCard('Net Worth').click();
  await expect(page.getByRole('heading', { name: 'Net Worth', level: 1 })).toBeVisible();
  const took = await page.evaluate(() => (window as unknown as { updated?: Promise<number> }).updated);
  expect(took, 'the update finished').toBeDefined();
  expect(took!).toBeLessThan(500);
});

test('Activity: month card, quick filters and day totals', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Activity');
  const card = page.locator('.month-card');
  await expect(card).toContainText('September 2026');
  await expect(card).toContainText('Spent');
  // Four round buttons under it.
  await expect(page.locator('.activity-panel .quick-actions button')).toHaveText(['Add', 'Import', 'Filter', /Review$/]);
  // Quick filter: money in only.
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByRole('button', { name: 'Income', exact: true }).click();
  // The menu goes the way it came, out of reach while it does.
  await page.locator('.leaving .action-sheet').waitFor({ state: 'attached' });
  await expect(page.getByRole('button', { name: 'Income', exact: true })).toHaveCount(0);
  await expect(page.locator('.action-sheet')).toHaveCount(0);
  await expect(page.locator('.filter-button')).toHaveText('Income');
  const rows = app.txnRows();
  await expect(rows.first()).toBeVisible();
  for (const text of await rows.allInnerTexts()) expect(text).toMatch(/Income|Interest/);
  await page.getByRole('button', { name: /^Filters/ }).click();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.locator('.filter-button')).toHaveText('Filter');
  // The arrows show one month at a time.
  await card.getByRole('button', { name: 'Previous month' }).click();
  await expect(card).toContainText('August 2026');
  await expect(page.locator('.section-title').first()).toContainText(/Aug/);
  await expect(page.locator('.section-title .day-total').first()).toBeVisible();
});

test('Activity: your cards under the total; tap one for only its transactions', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Activity');
  const front = page.locator('.stack-card.front');
  const account = page.getByLabel('Filter by account').locator('option:checked');
  // Where the cards sit in the colored top (which moves as a whole while the screen builds in).
  const stackTop = () =>
    page.evaluate(() => document.querySelector('.card-stack')!.getBoundingClientRect().top - document.querySelector('.activity-hero')!.getBoundingClientRect().top);
  const top = await stackTop();
  // Credit first, with the debit card's edge above it. (Only the top of the front card shows, so tap there.)
  await expect(front).toContainText('Discover Credit card');
  await expect(page.locator('.stack-card.behind')).toHaveCount(1);
  await expect(page.locator('.month-card')).toContainText('Totals are for all your accounts');
  await front.click({ position: { x: 120, y: 16 } });
  await expect(front).toHaveAttribute('aria-pressed', 'true');
  await expect(account).toHaveText('Discover Credit card');
  await expect(page.locator('.month-card')).toContainText('Totals are for this month and your filters');
  // The pill and the note above are always there, so the cards never move under your finger; and bringing the
  // card into view (as focus does) never scrolls the colored top.
  await expect(page.locator('.hero-pill')).toBeVisible();
  await front.scrollIntoViewIfNeeded();
  await front.focus();
  // To the pixel: the screen's intro leaves sub-pixel rounding, and a real jump is 23 px or more.
  expect(await stackTop()).toBeCloseTo(top, 0);
  // An edge brings that card forward, showing only its transactions: it glides down to the front.
  await page.locator('.stack-card.behind').click({ position: { x: 120, y: 8 } });
  expect(await page.evaluate(() => document.getAnimations().some((a) => ((a.effect as KeyframeEffect | null)?.target as Element | null)?.classList.contains('stack-card')))).toBe(true);
  await expect(front).toContainText('New Checking');
  await expect(front).toHaveAttribute('aria-pressed', 'true');
  await expect(account).toHaveText('New Checking');
  // Tapped again: every account, with the first card back in front.
  await front.click({ position: { x: 120, y: 16 } });
  await expect(front).toHaveAttribute('aria-pressed', 'false');
  await expect(front).toContainText('Discover Credit card');
  await expect(account).toHaveText('Accounts');
});

test('detail pages: a category, a store and an account', async ({ app, page }) => {
  await app.importAll();
  // Search → a category page: average, chart, budget, places, pin.
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByLabel('Search or ask').fill('coffee');
  await page.locator('.top-hit').click();
  const sheet = app.sheet();
  await expect(sheet.locator('.detail-hero-card')).toContainText('Average a month');
  await expect(sheet.locator('.detail-budget')).toBeVisible();
  await sheet.getByRole('button', { name: 'Pin', exact: true }).click();
  await expect(page.getByText('Pinned to Browse')).toBeVisible();
  // A store from the category's top places.
  await sheet.locator('.place-row').first().click();
  await expect(app.sheet().locator('.detail-hero-card')).toContainText('this year');
  await expect(app.sheet()).toContainText('Every visit');
  // The pinned category shows up in Browse.
  await app.tab('Browse');
  await expect(page.locator('.browse-pin', { hasText: 'Coffee' })).toContainText('this month');
  // An account page from Net Worth.
  await app.tab('Net Worth');
  await page.locator('.pay-card', { hasText: 'Checking' }).first().click();
  await expect(app.sheet().locator('.pay-card.big')).toContainText('balance');
  await expect(app.sheet().locator('.detail-hero-card')).toContainText('checked against the bank');
  await expect(app.sheet().getByRole('button', { name: /All .* transactions/ })).toBeVisible();
});

test('getting around: pages push and remember, a swipe goes back, one sheet at a time @smoke', async ({ app, page }) => {
  await app.importAll();
  const heading = (name: string) => page.getByRole('heading', { name, level: 1 });
  // Browse keeps where you'd scrolled after a page.
  await app.tab('Browse');
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  // Where Browse was at the moment of the tap (clicking may scroll a little to reach the card first).
  await page.evaluate(() => document.addEventListener('pointerdown', () => ((window as unknown as { tapY: number }).tapY = window.scrollY), { capture: true, once: true }));
  await app.browseCard('Net Worth').click();
  await expect(heading('Net Worth')).toBeVisible();
  const scrolled = await page.evaluate(() => (window as unknown as { tapY: number }).tapY);
  expect(scrolled).toBeGreaterThan(0);
  await page.locator('.back-pill').click();
  await expect(heading('Browse')).toBeVisible();
  // Back exactly where you were.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrolled);
  // Browse remembers the page you left it on; tapped again, it goes back to its start.
  await app.browseCard('Spending').click();
  await page.locator('.tabbar button', { hasText: 'Today' }).click();
  await page.locator('.tabbar button', { hasText: 'Browse' }).click();
  await expect(heading('Spending')).toBeVisible();
  await page.locator('.tabbar button', { hasText: 'Browse' }).click();
  await expect(heading('Browse')).toBeVisible();
  // A swipe from the left edge goes back.
  await app.browseCard('Spending').click();
  await expect(heading('Spending')).toBeVisible();
  await page.evaluate(async () => {
    const main = document.querySelector('main.screen')!;
    const send = (type: string, x: number) =>
      main.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: 300, button: 0 }));
    send('pointerdown', 6);
    for (let x = 20; x <= 260; x += 40) {
      send('pointermove', x);
      await new Promise((r) => requestAnimationFrame(r));
    }
    send('pointerup', 260);
  });
  await expect(heading('Browse')).toBeVisible();
  // A sheet opened from a sheet slides in inside it, and its back button returns: Settings → About.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await app.sheet().getByRole('button', { name: 'About', exact: true }).click();
  await expect(app.sheet().getByRole('heading', { name: 'About' })).toBeVisible();
  await expect(page.locator('.sheet-layer.pushed')).toHaveCount(1);
  await app.sheet().getByRole('button', { name: 'Done' }).click();
  // Going back slides it out to the right (it once sat still, then vanished).
  const slidingOut = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .some((a) => (a as CSSTransition).transitionProperty === 'transform' && !!((a.effect as KeyframeEffect | null)?.target as Element | null)?.closest('.sheet-layer.pushed.closing')),
    );
  expect(await slidingOut()).toBe(true);
  await expect(app.sheet().getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.locator('.sheet-layer.pushed')).toHaveCount(0);
  // Pulled down by its header, a sheet closes…
  const pull = async (distance: number) => {
    const box = (await app.sheet().locator('.sheet-top').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 10);
    await page.mouse.down();
    for (let y = 20; y <= distance; y += 30) await page.mouse.move(box.x + box.width / 2, box.y + y);
    await page.mouse.up();
  };
  await pull(260);
  await expect(page.locator('.sheet')).toHaveCount(0);
  // …but an editor only gives a little, and springs back with what you typed.
  await app.tab('Activity');
  await app.txnRows().first().click();
  await pull(300);
  await page.waitForTimeout(600);
  await expect(app.sheet().getByRole('heading', { name: 'Transaction' })).toBeVisible();
});
