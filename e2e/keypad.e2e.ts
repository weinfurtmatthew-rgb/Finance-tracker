import { expect, test } from './helpers';

test('numbers are typed on the app’s own keypad, not the phone’s keyboard @smoke', async ({ app, page }) => {
  await app.importAll();
  await app.tab('Activity');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  // A new transaction starts in its amount, with the keypad up and the phone's keyboard kept down.
  const amount = page.getByLabel('Amount');
  await expect(amount).toBeFocused();
  await expect(amount).toHaveAttribute('inputmode', 'none');
  const pad = page.locator('.number-pad');
  await expect(pad).toBeVisible();
  await expect(pad).toHaveAccessibleName('Keypad');
  await expect(pad.locator('.np-name')).toHaveText('Amount');
  const key = (name: string) => pad.getByRole('button', { name, exact: true });
  // A lone zero gives way to the next digit; one point; delete takes the last character.
  for (const k of ['0', '4', '2', 'Decimal point', '5', '5', '5', 'Delete']) await key(k).click();
  await expect(amount).toHaveValue('42.55');
  await key('Decimal point').click();
  await expect(amount).toHaveValue('42.55');
  // Typing words puts it away; tapping back into the number brings it up; Done puts it away.
  await page.getByPlaceholder('Who was it?').fill('Corner Store');
  // It slides away (out of reach while it does) rather than vanishing.
  await page.locator('.number-pad.leaving').waitFor({ state: 'attached' });
  await expect(pad).toBeHidden();
  await amount.click();
  await expect(pad).toBeVisible();
  await key('Done').click();
  await expect(pad).toBeHidden();
  // Focus that isn't a tap (a hardware keyboard, a script) leaves it down, and a keyboard still types.
  await amount.focus();
  await expect(pad).toBeHidden();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('5');
  await expect(amount).toHaveValue('42.55');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(app.txnRows('Corner Store').first()).toContainText('−$42.55');

  // An amount you're not typing in is grouped like every other one; tapping in gives plain digits to edit. (In the
  // sheet that opens: the one just saved can still be sliding away, its Amount field with it.)
  await app.txnRows('Oak Apartments').first().click();
  const rent = app.sheet().getByLabel('Amount');
  await expect(rent).toHaveValue('1,650.00');
  await rent.click();
  await expect(rent).toHaveValue('1650.00');
  await expect(pad).toBeVisible();
  await key('Done').click();
  await expect(rent).toHaveValue('1,650.00');
  await app.closeSheets();

  // A whole-number field has no point and stops at its length: a card's last 4 digits.
  await app.tab('Net Worth');
  await page.locator('.pay-card', { hasText: 'Discover' }).click();
  await app.sheet().getByRole('button', { name: 'Edit', exact: true }).click();
  const last4 = app.field('Last 4 digits').locator('input');
  await last4.click();
  await expect(pad).toBeVisible();
  await expect(pad.locator('.np-name')).toHaveText('Last 4 digits');
  await expect(pad.getByRole('button', { name: 'Decimal point' })).toHaveCount(0);
  for (const k of ['2', '1', '7', '9', '9']) await key(k).click();
  await expect(last4).toHaveValue('2179');
});
