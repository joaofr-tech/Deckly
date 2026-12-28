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

test('is light on a phone in dark mode, even if the old version saved that choice', async ({ browser }) => {
  const page = await browser.newPage({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.setItem('deckly_theme', 'dark'));
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 247, 245)');
});

// 640px: the tabs move to the top bar. 1024px: the address of the account appears next to the status.
for (const width of [640, 1024]) {
  test(`the longest status does not cover the tabs at ${width}px`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('deckly_account', JSON.stringify({
      id: '00000000-0000-4000-8000-000000000001', email: 'a.very.long.address@example.com'
    })));
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await addWord(page, 'candid');
    const deck = (await page.getByRole('navigation').getByRole('button', { name: 'Deck' }).boundingBox())!;
    const status = (await page.getByRole('banner').getByRole('button', { name: /^Sign in to sync/ }).boundingBox())!;
    expect(status.x).toBeGreaterThanOrEqual(deck.x + deck.width);
  });
}

/** The fonts that really draw the screen, not the ones that the page asks for. */
async function fontsOnScreen(page: Page) {
  const browser = await page.context().newCDPSession(page);
  await browser.send('DOM.enable');
  await browser.send('CSS.enable');
  const { root } = await browser.send('DOM.getDocument');
  const { nodeIds } = await browser.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'body *' });
  const used = await Promise.all(nodeIds.map(nodeId => browser.send('CSS.getPlatformFontsForNode', { nodeId })));
  return [...new Set(used.flatMap(({ fonts }) => fonts.map(font => font.familyName)))];
}

test('every letter is in Inter, also without internet', async ({ page, context }) => {
  const note = 'sincero, não é "cândido" /ˈkændɪd/';
  await page.goto('/');
  await tab(page, /^Add$/);
  await page.locator('#add-note-input').fill(note);
  await addWord(page, 'candid');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await page.reload();
  await tab(page, /^Deck$/);
  await expect(page.getByText(note)).toBeVisible();
  for (const screen of [/^Deck$/, /^Add$/, /^Study/]) {
    await tab(page, screen);
    await expect.poll(() => fontsOnScreen(page)).toEqual(['Inter']);
  }
});
