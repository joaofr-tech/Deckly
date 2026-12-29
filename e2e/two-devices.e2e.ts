import { expect, test as base, type Browser, type Page } from '@playwright/test';

const { DECKLY_EMAIL, DECKLY_PASSWORD, MAIL_URL } = process.env;
const published = Boolean(process.env.DECKLY_URL);

/** One device: a browser of its own, with its own storage and connection. */
class Device {
  constructor(readonly page: Page) {}

  static async open(browser: Browser, kind: 'computer' | 'phone') {
    const context = await browser.newContext(
      kind === 'phone'
        ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }
        : { viewport: { width: 1280, height: 800 } }
    );
    const device = new Device(await context.newPage());
    await device.page.goto('/');
    return device;
  }

  tab(name: 'Study' | 'Add') {
    const pattern = name === 'Study' ? /^Study/ : /^Add$/;
    return this.page.getByRole('navigation').getByRole('button', { name: pattern }).click();
  }
  async synced() {
    await expect(this.page.getByRole('banner')).toHaveAttribute('data-sync', 'synced');
    await expect(this.page.getByRole('banner').getByText('Synced', { exact: true })).toHaveCount(0);
  }
  status(text: string | RegExp) { return expect(this.page.getByRole('banner').getByText(text)).toBeVisible(); }
  signedOut() { return expect(this.page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible(); }
  /** Waits until a change made here is in the account. For two seconds, while it waits to go up, data-sync is "syncing". */
  async uploaded() {
    await expect(this.page.getByRole('banner')).toHaveAttribute('data-sync', 'syncing');
    await this.synced();
  }
  setOffline(offline: boolean) { return this.page.context().setOffline(offline); }
  /** What a phone does when the app returns to the screen. */
  comeBack() { return this.page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); }

  async submit(email: string, password: string) {
    const window = this.page.locator('form');
    await window.getByLabel('Email').fill(email);
    await window.getByLabel('Password').fill(password);
    await window.locator('[type=submit]').click();
  }
  async signIn({ email, password }: Account) {
    await this.page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await this.submit(email, password);
    await expect(this.page.getByTitle('Sign out')).toBeVisible();
  }
  async signOut(expectWarning?: RegExp) {
    await this.page.getByTitle('Sign out').click();
    const dialog = this.page.getByRole('dialog', { name: 'Sign out?' });
    await expect(dialog).toBeVisible();
    if (expectWarning) await expect(dialog).toContainText(expectWarning);
    await dialog.getByRole('button', { name: 'Sign out', exact: true }).click();
    await this.signedOut();
  }
  async add(word: string, meaning = '') {
    await this.tab('Add');
    await this.page.getByPlaceholder('English word or phrase').fill(word);
    if (meaning) {
      await this.page.getByRole('button', { name: 'Flip' }).click();
      await this.page.getByPlaceholder('Meaning (optional)').fill(meaning);
    }
    await this.page.getByRole('button', { name: 'Add word' }).click();
    await expect(this.row(word)).toBeVisible();
  }
  /** Answers "Got it" twice on the only new card so it graduates to tomorrow. */
  async graduate(word: string) {
    await this.tab('Study');
    for (let i = 0; i < 2; i++) {
      await expect(this.page.getByRole('heading', { name: word, exact: true }).first()).toBeVisible();
      await this.page.getByRole('button', { name: 'Show answer' }).click();
      await this.page.getByRole('button', { name: /Got it/i }).click();
    }
  }
  row(word: string) { return this.page.getByRole('listitem').filter({ hasText: word }); }
  async has(word: string, when?: string) {
    await this.tab('Add');
    await expect(this.row(word)).toBeVisible();
    if (when) await expect(this.row(word)).toContainText(when);
  }
  async hasNot(word: string) {
    await this.tab('Add');
    await expect(this.row(word)).toHaveCount(0);
  }
  async edit(word: string, newMeaning: string) {
    await this.tab('Add');
    const row = this.row(word);
    await row.getByTitle('Edit word').click();
    await this.page.getByLabel('Edit meaning').fill(newMeaning);
    await this.page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(row).toContainText(newMeaning);
  }
  async delete(word: string) {
    await this.tab('Add');
    const row = this.row(word);
    await row.getByTitle('Delete word').click();
    await row.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(row).toHaveCount(0); // the name itself stays for five seconds, next to "Undo"
  }
}

interface Account { email: string; password: string }

const newAddress = () => `test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;

/** The link of the last e-mail to an address, from the local mailbox. */
async function linkFor(email: string, subject: RegExp): Promise<string> {
  let link = '';
  await expect.poll(async () => {
    const { messages } = await (await fetch(`${MAIL_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const message = messages.find((m: { Subject: string }) => subject.test(m.Subject));
    if (message) {
      const { HTML } = await (await fetch(`${MAIL_URL}/api/v1/message/${message.ID}`)).json();
      link = /href="([^"]+verify[^"]+)"/.exec(HTML)![1].replace(/&amp;/g, '&');
    }
    return link;
  }).not.toBe('');
  return link;
}

const test = base.extend<{ account: Account; computer: Device; phone: Device }>({
  account: async ({ browser }, use) => {
    if (published) return use({ email: DECKLY_EMAIL!, password: DECKLY_PASSWORD! });
    const account = { email: newAddress(), password: 'first-password' };
    const { page } = await Device.open(browser, 'computer');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.getByRole('button', { name: /sign up/i }).click();
    await new Device(page).submit(account.email, account.password);
    await expect(page.getByText('Confirm your email')).toBeVisible();
    await page.request.get(await linkFor(account.email, /confirm/i), { maxRedirects: 0 });
    await page.context().close();
    await use(account);
  },
  computer: async ({ browser }, use) => { const device = await Device.open(browser, 'computer'); await use(device); await device.page.context().close(); },
  phone: async ({ browser }, use) => { const device = await Device.open(browser, 'phone'); await use(device); await device.page.context().close(); }
});

const word = (name: string) => `${name} ${Date.now().toString(36)}`;

test('a word typed on the computer appears on the phone, and the other way around', async ({ account, computer, phone }) => {
  const [before, after, reply] = [word('before'), word('after'), word('reply')];

  await computer.signedOut();
  await computer.add(before, 'typed before signing in');
  await computer.signIn(account);
  await computer.synced();

  await phone.signIn(account);
  await phone.has(before, 'new');
  await expect(phone.page.getByText('typed before signing in')).toBeVisible();

  await computer.add(after);
  await computer.uploaded();
  await phone.comeBack();
  await phone.has(after, 'new');

  await phone.add(reply);
  await phone.uploaded();
  await computer.comeBack();
  await computer.has(reply, 'new');

  for (const w of [before, after, reply]) await computer.delete(w);
  await computer.uploaded();
  await phone.comeBack();
  await phone.hasNot(reply);
});

test('changes made without internet arrive later, and the newest one wins on both', async ({ account, computer, phone }) => {
  const w = word('stubborn');
  await computer.signIn(account);
  await computer.add(w);
  await computer.uploaded();
  await phone.signIn(account);
  await phone.has(w, 'new');

  // The computer graduates the word offline, and the phone looks for news before that change goes up.
  await computer.setOffline(true);
  await computer.graduate(w);
  await computer.status('Offline (1)');
  await phone.comeBack();
  await phone.synced();
  await computer.setOffline(false);
  await computer.synced();
  await phone.comeBack();
  await phone.has(w, 'tomorrow');

  // The phone edits it offline, then the computer deletes it. The deletion is newer, although it goes up first.
  await phone.setOffline(true);
  await phone.edit(w, 'edited offline');
  await computer.delete(w);
  await computer.uploaded();
  await phone.setOffline(false);
  await phone.synced();
  await phone.hasNot(w);
  await computer.comeBack();
  await computer.synced();
  await computer.hasNot(w);
});

test('signing out asks for confirmation, warns about pending words, and does not touch the other device', async ({ account, computer, phone }) => {
  const w = word('fragile');
  await phone.signIn(account);
  await computer.signIn(account);
  await computer.synced();
  await computer.setOffline(true);
  await computer.add(w);
  await computer.status('Offline (1)');

  await computer.signOut(/1 word has changes that did not go up yet/);
  await computer.hasNot(w);

  await computer.setOffline(false);
  await computer.signIn(account);
  await computer.synced();
  await phone.comeBack();
  await phone.has(w, 'new');

  await computer.signOut(/Your words stay saved in your account/);
  await phone.delete(w);
  await phone.uploaded();
});

test('opens without internet', async ({ account, phone }) => {
  const w = word('portable');
  await phone.signIn(account);
  await phone.add(w);
  await phone.uploaded();
  await phone.page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await phone.page.reload();
  await phone.setOffline(true);
  await phone.page.reload();
  await phone.status('Offline');
  await phone.delete(w);
  await phone.setOffline(false);
  await phone.synced();
});

test.describe('e-mail', () => {
  test.skip(published, 'needs the local mailbox');

  test('the confirmation link comes back to the app, already signed in', async ({ browser, computer }) => {
    const account = { email: newAddress(), password: 'first-password' };
    const { page } = computer;
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.getByRole('button', { name: /sign up/i }).click();
    await computer.submit(account.email, account.password);
    await expect(page.getByText(account.email)).toBeVisible();

    await page.getByRole('button', { name: 'I Confirmed, Sign In' }).click();
    await expect(page.getByRole('alert')).toContainText('not confirmed yet');

    const phone = await Device.open(browser, 'phone');
    await phone.page.goto(await linkFor(account.email, /confirm/i));
    await expect(phone.page).toHaveURL(/127\.0\.0\.1:4173/);
    await phone.synced();

    await page.getByRole('button', { name: 'I Confirmed, Sign In' }).click();
    await computer.synced();
  });

  test('a forgotten password can be replaced, and a used link says so', async ({ account, computer, phone }) => {
    const { page } = computer;
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await computer.submit(account.email, 'not-the-password');
    await expect(page.getByRole('alert')).toHaveText('Wrong email or password.');
    await page.getByRole('button', { name: 'Forgot your password?' }).click();
    await page.getByLabel('Email').fill(account.email);
    await page.getByRole('button', { name: 'Send Link' }).click();
    await expect(page.getByText('Check your email')).toBeVisible();

    const link = await linkFor(account.email, /reset/i);
    await phone.page.goto(link);
    await phone.page.locator('form').getByLabel('Password').fill('second-password');
    await phone.page.getByRole('button', { name: 'Save Password' }).click();
    await expect(phone.page.getByText('Choose a new password')).toHaveCount(0);
    await phone.synced();

    await page.getByRole('button', { name: 'Back to Sign In' }).click();
    await computer.submit(account.email, 'second-password');
    await computer.synced();

    const late = await Device.open(phone.page.context().browser()!, 'computer');
    await late.page.goto(link);
    await expect(late.page.getByRole('alert')).toContainText('expired or was already used');
  });

  test('an address with an account is told to sign in', async ({ account, computer }) => {
    await computer.page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await computer.page.getByRole('button', { name: /sign up/i }).click();
    await computer.submit(account.email, 'another-password');
    await expect(computer.page.getByRole('alert')).toContainText('already has an account');
  });
});
