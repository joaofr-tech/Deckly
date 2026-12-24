import { expect, test, type Page } from '@playwright/test';

const tab = (page: Page, name: RegExp) => page.getByRole('navigation').getByRole('button', { name }).click();

async function addWord(page: Page, word: string) {
  await tab(page, /^Add$/);
  await page.getByPlaceholder('English word or phrase...').fill(word);
  await page.keyboard.press('Enter');
  await expect(page.getByText(word, { exact: true })).toBeVisible();
}

test.describe('phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });

  test('an iPhone does not zoom into any field, as it does when the text is smaller than 16px', async ({ page }) => {
    const fields = page.locator('input, textarea');
    const check = async (howMany: number) => {
      await expect(fields).toHaveCount(howMany);
      const sizes = await fields.evaluateAll(all => all.map(field => parseFloat(getComputedStyle(field).fontSize)));
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(16);
    };
    await page.goto('/');
    await addWord(page, 'candid');
    await check(2);
    await tab(page, /^Study/);
    await page.getByRole('button', { name: 'Add note' }).click();
    await check(1);
    await tab(page, /^Deck$/);
    await page.getByTitle('Edit word').click();
    await check(3);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await check(5);
  });
});

test('the status does not cover the tabs in a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 800 });
  await page.goto('/');
  await addWord(page, 'candid');
  const deck = (await page.getByRole('navigation').getByRole('button', { name: 'Deck' }).boundingBox())!;
  const status = (await page.getByRole('banner').getByTitle(/only on this device/).boundingBox())!;
  expect(status.x).toBeGreaterThanOrEqual(deck.x + deck.width);
});
