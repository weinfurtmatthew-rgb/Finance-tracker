import { test as base, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export { expect };

/** The sample bank files are dated around this day, so the clock is frozen here for every test. */
export const TODAY = new Date('2026-09-29T12:00:00');

export const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

/**
 * A stand-in for the on-device AI model: letter-trigram vectors, so payees with similar spelling are
 * similar. Good enough to exercise the AI screens without downloading the real model.
 */
function installAiMock() {
  const vec = (t: string) => {
    const v = new Array(64).fill(0);
    const s = ` ${t.toLowerCase()} `;
    for (let i = 0; i < s.length - 2; i++) {
      let h = 0;
      for (const c of s.slice(i, i + 3)) h = (h * 31 + c.charCodeAt(0)) % 64;
      v[h] += 1;
    }
    const n = Math.hypot(...v) || 1;
    return v.map((x) => x / n);
  };
  (window as unknown as { __financeAiMock: unknown }).__financeAiMock = { embed: async (texts: string[]) => texts.map(vec) };
}

type Options = { withAi: boolean; today: Date };

/**
 * Every test starts on a fresh, empty app at a fixed date, and fails if the page throws or logs an
 * error.
 */
export const test = base.extend<Options & { app: App }>({
  withAi: [false, { option: true }],
  today: [TODAY, { option: true }],
  app: async ({ page, withAi, today }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.clock.setFixedTime(today);
    if (withAi) await page.addInitScript(installAiMock);
    await page.goto('./');
    // A fresh app opens with the intro (see onboarding.e2e.ts).
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page.getByText('Welcome')).toBeVisible();
    await use(new App(page));
    expect(errors, 'page errors').toEqual([]);
  },
});

/**
 * Open sheets: ones that have started sliding in (before that a new sheet sits still off-screen for a
 * frame, and a tap there would miss), leaving out one that's sliding away after being closed and one
 * waiting behind a sheet pushed inside it.
 */
const OPEN_SHEET = '.sheet-backdrop.shown .sheet:not(.closing .sheet):not(.covered .sheet)';
/** Sheets that have opened but not started sliding in yet (on a busy page, the next free frame can take a moment). */
const ARRIVING_SHEET = '.sheet-backdrop:not(.shown) .sheet:not(.closing .sheet)';

export class App {
  constructor(readonly page: Page) {}

  /** The top-most open sheet. */
  sheet() {
    return this.page.locator(OPEN_SHEET).last();
  }

  /**
   * Go somewhere from the tab bar (closing any open sheets first): a tab, a screen in Browse, or
   * Settings (the profile button).
   */
  async tab(name: 'Today' | 'Activity' | 'Browse' | 'Spending' | 'Recurring' | 'Net Worth' | 'Investments' | 'Credit Score' | 'Plan' | 'Settings') {
    const { page } = this;
    if (await page.locator(OPEN_SHEET).count()) await this.closeSheets();
    // Search swaps the tab bar for its box and a back button.
    if (await page.locator('.search-mode').count()) await page.locator('.tab-back').click();
    if (name === 'Today' || name === 'Activity') {
      await page.locator('.tabbar button', { hasText: name }).click();
      return;
    }
    await this.browseStart();
    if (name === 'Browse') return;
    if (name === 'Settings') await page.getByRole('button', { name: 'Settings', exact: true }).click();
    else await this.browseCard(name === 'Recurring' ? 'Bills & Subscriptions' : name).click();
  }

  /** Settings → one of its pages (Backup & Restore, Security, Appearance, Stocks & AI, About, …). */
  async settings(name: string) {
    await this.tab('Settings');
    await this.sheet().getByRole('button', { name, exact: true }).click();
    await expect(this.sheet().getByRole('heading', { name, exact: true })).toBeVisible();
  }

  /** Browse at its start: it comes back to the page you left it on, and tapped again goes to its start. */
  async browseStart() {
    const { page } = this;
    const browse = page.locator('.tabbar button', { hasText: 'Browse' });
    const start = page.getByRole('heading', { name: 'Browse', level: 1 });
    await browse.click();
    await expect(page.locator('.back-pill').or(start)).toBeVisible();
    if (await page.locator('.back-pill').isVisible()) await browse.click();
    await expect(start).toBeVisible();
  }

  /** Opens Import: it lives in Activity (and on the first-run screen). */
  async openImport() {
    const importButton = this.page.getByRole('button', { name: /Import a Bank File|Import a file/ });
    if (!(await importButton.count())) await this.tab('Activity');
    await importButton.first().click();
  }

  /** A row on Today's To do list (showing the whole list first). */
  async todo(text: string | RegExp) {
    await this.tab('Today');
    const more = this.page.locator('.todo-more');
    if (await more.count()) await more.click();
    return this.page.locator('.todo-row', { hasText: text });
  }

  /** A feature in Browse (list or tiles), by its title. */
  browseCard(title: string) {
    return this.page.locator('.browse-card, .browse-row').filter({ has: this.page.locator('.browse-card-title', { hasText: new RegExp(`^${title}$`) }) });
  }

  /** Browse → Plan (a page). */
  async openPlan() {
    await this.tab('Plan');
    await expect(this.page.getByRole('heading', { name: 'Plan', level: 1 })).toBeVisible();
  }

  /** Browse → Plan → one of its calculators (a sheet). */
  async planCalc(name: string) {
    await this.openPlan();
    await this.page.locator('main .row', { hasText: name }).click();
  }

  /** Import a bank file through the real flow and return the summary text. */
  async importFile(file: string, opts: { type?: string; newAccountName?: string } = {}) {
    const { page } = this;
    await this.openImport();
    await page.locator('.drop input[type=file]').setInputFiles(fixture(file));
    await expect(page.getByText('Review Import')).toBeVisible();
    if (opts.newAccountName) {
      await this.field('Account').locator('select').selectOption('__new__');
      await this.field('Name').locator('input').fill(opts.newAccountName);
    }
    if (opts.type) await this.field('Type').locator('select').selectOption(opts.type);
    await page.getByRole('button', { name: /^Import \d+/ }).click();
    await expect(page.getByText(/Imported \d+ transactions?/)).toBeVisible();
    return (await this.sheet().locator('.empty').innerText()).replace(/\s+/g, ' ');
  }

  /** Close every open sheet. */
  async closeSheets() {
    const { page } = this;
    for (;;) {
      // One still arriving is closed too, once it's there to tap.
      await expect(page.locator(ARRIVING_SHEET)).toHaveCount(0);
      if (!(await page.locator(OPEN_SHEET).count())) break;
      // A sheet may be closing on its own (after Save): then there's nothing to click.
      await page
        .locator(OPEN_SHEET)
        .last()
        .locator('.sheet-header button')
        .first()
        .click({ timeout: 3000 })
        .catch(() => {});
      await page.waitForTimeout(300);
    }
    await expect(page.locator('.sheet')).toHaveCount(0);
  }

  /** The usual starting point: checking, a Discover card and a savings account. */
  async importAll() {
    await this.importFile('checking.csv', { type: 'checking' });
    await this.closeSheets();
    await this.importFile('discover.csv');
    await this.closeSheets();
    await this.importFile('savings.csv', { type: 'savings', newAccountName: 'High-Yield Savings' });
    await this.closeSheets();
  }

  /** A form field by its label (not by text inside its control, like a dropdown's options). */
  field(label: string | RegExp) {
    return this.sheet()
      .locator('.field')
      .filter({ has: this.page.locator('.field-label', { hasText: label }) });
  }

  txnRows(text?: string | RegExp) {
    return this.page.locator('.txn-row', text ? { hasText: text } : undefined);
  }
}
