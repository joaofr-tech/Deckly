import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Cloud } from '../test/cloud';
import { ACCOUNT, createDevice, type Device } from '../test/device';

describe('the account on the screen', () => {
  let cloud: Cloud;
  let phone: Device;

  beforeAll(async () => { cloud = await Cloud.start(); });
  afterAll(() => cloud.stop());
  beforeEach(async () => {
    await cloud.reset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    phone = await createDevice(cloud);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  const open = () => phone.run(async () => {
    render(<phone.app.App />);
    await act(() => new Promise(done => setTimeout(done, 50)));
  });
  const press = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const fill = (email: string, password: string) => {
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), { target: { value: email } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: password } });
    fireEvent.submit(screen.getByPlaceholderText('••••••••').closest('form')!);
  };
  const signIn = async ({ email, password } = ACCOUNT) => {
    press(/^sign in$/i);
    fill(email, password);
    await screen.findByTitle(/sign out/i);
  };
  const expectSynced = async (timeout = 1000) => {
    await waitFor(() => expect(screen.getByRole('banner')).toHaveAttribute('data-sync', 'synced'), { timeout });
    expect(screen.queryByText(/^synced$/i)).toBeNull();
  };
  const addWord = async (word: string) => {
    press(/^add$/i);
    const input = screen.getByPlaceholderText(/english word or phrase/i);
    fireEvent.change(input, { target: { value: word } });
    press(/add word/i);
    await screen.findByText(word);
  };

  describe('creating an account', () => {
    const signUp = (email: string, password: string) => {
      press(/^sign in$/i);
      press(/sign up/i);
      fill(email, password);
    };

    it('says that the address has to be confirmed, with a link that returns to the app', async () => {
      cloud.confirmEmail = true;
      await open();
      signUp('new@example.com', 'secret-1');
      expect(await screen.findByText(/we sent a link to/i)).toBeVisible();
      expect(screen.getByText('new@example.com')).toBeVisible();

      press(/send it again/i);
      expect(await screen.findByText(/^sent\./i)).toBeVisible();
      expect(cloud.emails).toEqual(Array(2).fill({ to: 'new@example.com', returnsTo: 'http://localhost:3000/' }));
    });

    it('says that the address already has an account', async () => {
      await cloud.addUser(ACCOUNT.email, ACCOUNT.password);
      await open();
      signUp(ACCOUNT.email, 'another-one');
      expect(await screen.findByText(/already has an account/i)).toBeVisible();
    });

    it('goes straight in when the server asks for no confirmation', async () => {
      await open();
      signUp('new@example.com', 'secret-1');
      expect(await screen.findByTitle(/sign out/i)).toBeVisible();
    });
  });

  describe('signing in', () => {
    it('explains a wrong password', async () => {
      await cloud.addUser(ACCOUNT.email, ACCOUNT.password);
      await open();
      press(/^sign in$/i);
      fill(ACCOUNT.email, 'wrong');
      expect(await screen.findByText(/wrong email or password/i)).toBeVisible();
    });

    it('explains an address that was not confirmed and offers the link again', async () => {
      await cloud.addUser(ACCOUNT.email, ACCOUNT.password, false);
      await open();
      press(/^sign in$/i);
      fill(ACCOUNT.email, ACCOUNT.password);
      expect(await screen.findByRole('button', { name: /send it again/i })).toBeVisible();
    });

    it('sends a link for a forgotten password, which returns to the app', async () => {
      await cloud.addUser(ACCOUNT.email, ACCOUNT.password);
      await open();
      press(/^sign in$/i);
      press(/forgot your password/i);
      const email = screen.getByPlaceholderText('name@example.com');
      fireEvent.change(email, { target: { value: ACCOUNT.email } });
      fireEvent.submit(email.closest('form')!);
      expect(await screen.findByText(/check your email/i)).toBeVisible();
      expect(cloud.emails).toEqual([{ to: ACCOUNT.email, returnsTo: 'http://localhost:3000/' }]);
    });

    it('explains that there is no internet', async () => {
      await open();
      phone.state.online = false;
      press(/^sign in$/i);
      fill(ACCOUNT.email, ACCOUNT.password);
      expect(await screen.findByText(/you're offline/i)).toBeVisible();
    });

    it('explains that the server does not answer', async () => {
      await open();
      cloud.reachable = false;
      press(/^sign in$/i);
      fill(ACCOUNT.email, ACCOUNT.password);
      expect(await screen.findByText(/can't reach the server/i)).toBeVisible();
    });

    it('uploads the words that were added before it', async () => {
      await cloud.addUser(ACCOUNT.email, ACCOUNT.password);
      await open();
      await addWord('wanderlust');
      await signIn();
      await waitFor(async () => expect(await cloud.query(`select word from public.deckly_words`)).toEqual([{ word: 'wanderlust' }]));
      await expectSynced();
    });
  });

  describe('signing out', () => {
    beforeEach(async () => { await cloud.addUser(ACCOUNT.email, ACCOUNT.password); });

    const confirmSignOut = () => {
      const dialog = screen.getByRole('dialog', { name: /sign out\?/i });
      fireEvent.click(within(dialog).getByRole('button', { name: /^sign out$/i }));
    };

    it('warns in a popup about words that did not go up, and keeps them for the next sign-in', async () => {
      await open();
      await signIn();
      phone.state.online = false;
      await addWord('fragile');

      fireEvent.click(screen.getByTitle(/sign out/i));
      const dialog = await screen.findByRole('dialog', { name: /sign out\?/i });
      expect(within(dialog).getByText(/1 word has changes that did not go up yet/i)).toBeVisible();

      // Choosing Cancel keeps the user signed in.
      fireEvent.click(within(dialog).getByRole('button', { name: /^cancel$/i }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByTitle(/sign out/i)).toBeVisible();

      fireEvent.click(screen.getByTitle(/sign out/i));
      await screen.findByRole('dialog', { name: /sign out\?/i });
      confirmSignOut();
      expect(await screen.findByRole('button', { name: /^sign in$/i })).toBeVisible();
      press(/^recall/i);
      expect(await screen.findByText('Just Do It.')).toBeVisible(); // hidden from whoever comes next

      phone.state.online = true;
      await signIn();
      await waitFor(async () => expect(await cloud.query(`select word from public.deckly_words`)).toEqual([{ word: 'fragile' }]));
      expect((await screen.findAllByText('fragile'))[0]).toBeVisible();
    });

    it('asks for confirmation even when every word went up, and leaves none on the device after confirming', async () => {
      await open();
      await signIn();
      await addWord('safe');

      fireEvent.click(screen.getByTitle(/sign out/i));
      const dialog = await screen.findByRole('dialog', { name: /sign out\?/i });
      await waitFor(() => expect(within(dialog).getByText(/your words stay saved in your account/i)).toBeVisible());
      expect(screen.getByTitle(/sign out/i)).toBeVisible(); // did not sign out immediately

      confirmSignOut();
      expect(await screen.findByRole('button', { name: /^sign in$/i })).toBeVisible();
      expect(await cloud.query(`select word from public.deckly_words`)).toEqual([{ word: 'safe' }]);
      expect(await phone.app.db.words.count()).toBe(0);
    });

    it('leaves the other devices signed in', async () => {
      const computer = await createDevice(cloud);
      await computer.signIn();
      await open();
      await signIn();
      expect(cloud.activeSessions(ACCOUNT.email)).toBe(2);
      fireEvent.click(screen.getByTitle(/sign out/i));
      await screen.findByRole('dialog', { name: /sign out\?/i });
      confirmSignOut();
      await waitFor(() => expect(cloud.activeSessions(ACCOUNT.email)).toBe(1));
      expect(await computer.sync()).toMatchObject({ success: true });
    });
  });

  it('shows the new words when the app comes back to the screen', async () => {
    await cloud.addUser(ACCOUNT.email, ACCOUNT.password);
    const computer = await createDevice(cloud);
    await computer.signIn();
    await open();
    await signIn();
    expect(await screen.findByText('Just Do It.')).toBeVisible();

    await computer.add('newcomer');
    await computer.sync();
    await phone.run(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect((await screen.findAllByText('newcomer'))[0]).toBeVisible();

    // The phone sleeps in the middle of a request, and the answer never comes.
    press(/^add$/i);
    let asleep = false;
    cloud.onRequest = () => {
      if (asleep) return;
      asleep = true;
      return new Promise(() => {});
    };
    await phone.run(() => { window.dispatchEvent(new Event('focus')); });
    await waitFor(() => expect(asleep).toBe(true));
    await computer.add('latecomer');
    await computer.sync();
    await phone.run(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(await screen.findByText('latecomer')).toBeVisible();
  });

  it('keeps the words on the screen when the session ends by itself, and syncs after signing in again', async () => {
    await cloud.addUser(ACCOUNT.email, ACCOUNT.password);
    await open();
    await signIn();
    await addWord('faithful');
    await expectSynced(4000);

    cloud.endAllSessions();
    cloud.at('15:00');
    await phone.run(() => { window.dispatchEvent(new Event('focus')); });
    expect(await screen.findByText(/sign in to sync/i)).toBeVisible();
    await addWord('second');
    press(/^recall/i);
    expect(await screen.findByText(/2 cards to review/i)).toBeVisible();

    press(/sign in to sync/i);
    fill(ACCOUNT.email, ACCOUNT.password);
    await waitFor(async () => expect(await cloud.query(`select word from public.deckly_words order by word`)).toEqual([{ word: 'faithful' }, { word: 'second' }]));
    await expectSynced();
  });

  it('opens offline with the words of the account, even after the session expired', async () => {
    await cloud.addUser(ACCOUNT.email, ACCOUNT.password);
    await open();
    await signIn();
    await addWord('patience');
    await expectSynced(4000);
    cleanup();

    cloud.at('15:00');
    phone.state.online = false;
    await phone.reopen();
    await open();
    expect((await screen.findAllByText('patience'))[0]).toBeVisible();
    expect(screen.getByTitle(/sign out/i)).toBeVisible();
    await addWord('offline word');
    expect(await screen.findByText(/offline \(1\)/i)).toBeVisible();

    phone.state.online = true;
    await phone.run(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(async () => expect(await cloud.query(`select word from public.deckly_words order by word`)).toEqual([{ word: 'offline word' }, { word: 'patience' }]), { timeout: 4000 });
  });

  it('does not show the words of one account to another', async () => {
    await cloud.addUser(ACCOUNT.email, ACCOUNT.password);
    await cloud.addUser('bruno@example.com', 'bruno-pass');
    await phone.signIn();
    phone.state.online = false;
    await phone.add('private');
    phone.state.online = true;
    await phone.run(() => phone.app.supabase.auth.signOut({ scope: 'local' }));
    phone.storage.clear();
    await phone.reopen();

    await open();
    await signIn({ email: 'bruno@example.com', password: 'bruno-pass' });
    await expectSynced();
    expect(screen.getByText('Just Do It.')).toBeVisible();
    expect(await cloud.query(`select word from public.deckly_words`)).toEqual([]);
  });
});
