import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Cloud, SERVER_URL } from '../test/cloud';
import { ACCOUNT, createDevice, type Device } from '../test/device';
import { scheduleOf } from '../lib/schedule';

const DAY = 24 * 60 * 60 * 1000;

describe('one account on a computer and a phone', () => {
  let cloud: Cloud;
  let computer: Device;
  let phone: Device;

  beforeAll(async () => { cloud = await Cloud.start(); });
  afterAll(() => cloud.stop());

  beforeEach(async () => {
    await cloud.reset();
    await cloud.addUser(ACCOUNT.email, ACCOUNT.password);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    computer = await createDevice(cloud);
    phone = await createDevice(cloud);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('shows on the phone a word typed on the computer, and the other way around', async () => {
    await computer.signIn();
    await phone.signIn();

    await computer.add('ephemeral', 'short lived');
    await computer.sync();
    await phone.sync();
    expect(await phone.deck()).toEqual({ ephemeral: 'new' });
    expect((await phone.find('ephemeral')).notes).toBe('short lived');

    cloud.at('10:01');
    await phone.gotIt('ephemeral');
    await phone.sync();
    cloud.at('10:02');
    await computer.sync();
    expect(await computer.deck()).toEqual({ ephemeral: '10 min' });
  });

  it('gives a word the same schedule on both, whichever one is used to answer', async () => {
    await computer.signIn();
    await phone.signIn();
    await computer.add('candid');
    const waits: string[] = [];
    const answers: [Device, Device, boolean][] = [
      [computer, phone, true], [phone, computer, true], [computer, phone, true], [phone, computer, false], [computer, phone, true]
    ];
    for (const [here, there, remembered] of answers) {
      await (remembered ? here.gotIt('candid') : here.again('candid'));
      await here.sync();
      await there.sync();
      expect(scheduleOf(await there.find('candid'))).toEqual(scheduleOf(await here.find('candid')));
      waits.push((await there.deck()).candid);
      cloud.clock += 4 * DAY;
    }
    expect(waits).toEqual(['10 min', '1 day', '5 days', '10 min', '1 day']);
    expect((await phone.find('candid')).ease).toBeCloseTo(2.3);
  });

  it('signs in when the address was copied with /rest/v1/ at the end', async () => {
    const device = await createDevice(cloud, { serverUrl: `${SERVER_URL}/rest/v1/` });
    await device.signIn();
    await device.add('wander');
    expect(await device.sync()).toMatchObject({ success: true });
  });

  describe('words added before signing in', () => {
    it('go up after sign-in and reach the other device', async () => {
      await computer.add('wanderlust');
      await computer.signIn();
      await phone.signIn();
      expect(await phone.deck()).toEqual({ wanderlust: 'new' });
    });

    it('do not hold back the other words', async () => {
      await computer.signIn();
      const guest = await computer.run(() => computer.app.wordsRepo.addWord('local-guest', 'before'));
      await computer.add('after');
      await computer.sync();
      await phone.signIn();
      expect(guest.id).toBeDefined();
      expect(await phone.deck()).toEqual({ before: 'new', after: 'new' });
    });

    it('stay on the device without calling the server while nobody is signed in', async () => {
      vi.useRealTimers();
      await computer.add('alone');
      const states: string[] = [];
      await computer.run(() => { computer.app.syncEngine.subscribe(s => { states.push(s); }); });
      await computer.run(() => computer.app.syncEngine.triggerDebouncedSync('local-guest'));
      await new Promise(done => setTimeout(done, 2300));
      expect(cloud.requests).toEqual([]);
      expect(states).not.toContain('error');
    });
  });

  it('delivers a change made offline before the other device last synced', async () => {
    await computer.signIn();
    await computer.add('stubborn');
    await computer.sync();
    await phone.signIn();

    cloud.at('10:00');
    computer.state.online = false;
    await computer.gotIt('stubborn');

    cloud.at('10:05');
    await phone.sync();

    cloud.at('10:10');
    computer.state.online = true;
    await computer.sync();
    cloud.at('10:11');
    await phone.sync();
    expect(await phone.deck()).toEqual({ stubborn: '10 min' });
  });

  describe('the same word changed on both devices', () => {
    beforeEach(async () => {
      await computer.signIn();
      await computer.add('resilience');
      await computer.sync();
      await phone.signIn();
      cloud.at('10:01');
      await computer.sync();
    });

    it('keeps the newest change when the older one arrives last', async () => {
      cloud.at('10:02');
      computer.state.online = false;
      await computer.gotIt('resilience');
      cloud.at('10:05');
      await phone.gotIt('resilience');
      cloud.at('10:06');
      await phone.again('resilience');
      await phone.sync();
      cloud.at('10:10');
      computer.state.online = true;
      await computer.sync();
      cloud.at('10:11');
      await phone.sync();
      expect(await computer.deck()).toEqual({ resilience: '1 min' });
      expect(await phone.deck()).toEqual({ resilience: '1 min' });
    });

    it('keeps the newest change when it arrives last', async () => {
      cloud.at('10:02');
      await phone.gotIt('resilience');
      await phone.sync();
      cloud.at('10:03');
      await computer.remove('resilience');
      await computer.sync();
      cloud.at('10:04');
      await phone.sync();
      expect(await computer.deck()).toEqual({});
      expect(await phone.deck()).toEqual({});
    });

    it('ends equal even when the newer change was seen while the older one was waiting', async () => {
      cloud.at('10:05');
      await phone.gotIt('resilience');
      await phone.sync();
      cloud.at('10:06');
      // The computer has a change from 10:02 that is still waiting when it downloads the one from 10:05.
      cloud.onRequest = async method => {
        if (method !== 'GET') return;
        cloud.onRequest = null;
        const { id } = (await computer.app.db.words.toArray())[0];
        await computer.app.db.words.update(id, { notes: 'old', updated_at: new Date(Date.UTC(2026, 0, 5, 10, 2)).toISOString(), sync_status: 'pending_sync' });
      };
      await computer.sync();
      cloud.at('10:07');
      await computer.sync();
      await phone.sync();
      expect(await computer.deck()).toEqual({ resilience: '10 min' });
      expect((await computer.find('resilience')).notes ?? null).toBe((await phone.find('resilience')).notes ?? null);
    });
  });

  it('uploads a change made while the same word was going up', async () => {
    await computer.signIn();
    await computer.add('serendipity');
    cloud.onRequest = async method => {
      if (method !== 'POST') return;
      cloud.onRequest = null;
      await computer.gotIt('serendipity');
    };
    await computer.sync();
    await computer.sync();
    await phone.signIn();
    expect(await phone.deck()).toEqual({ serendipity: '10 min' });
  });

  it('brings a whole deck to a new device, however few words the server puts in one answer', async () => {
    cloud.maxRows = 40;
    await computer.signIn();
    await computer.run(() => computer.app.db.words.bulkPut(Array.from({ length: 130 }, (_, i) => ({
      id: crypto.randomUUID(), user_id: computer.owner, word: `word ${i}`, status: 'active' as const, is_deleted: false,
      created_at: new Date(cloud.clock + i).toISOString(), updated_at: new Date(cloud.clock + i).toISOString(), sync_status: 'pending_sync' as const
    }))));
    await computer.sync();
    await phone.signIn();
    expect(await phone.run(() => phone.app.db.words.count())).toBe(130);
  });

  it('sends the good words when the server refuses one of them', async () => {
    await computer.signIn();
    await computer.add('first');
    const { id } = await computer.add('broken');
    await computer.add('last');
    await computer.run(() => computer.app.db.words.update(id, { status: 'nonsense' as any }));
    expect(await computer.sync()).toMatchObject({ success: false });
    await phone.signIn();
    expect(await phone.deck()).toEqual({ first: 'new', last: 'new' });
  });

  describe('a device with the wrong clock', () => {
    it('one day behind: sends and receives everything', async () => {
      phone = await createDevice(cloud, { clockError: -DAY });
      await computer.signIn();
      await phone.signIn();
      await computer.add('from the computer');
      await computer.sync();
      cloud.at('10:05');
      await phone.sync();
      await phone.add('from the phone');
      await phone.gotIt('from the computer');
      await phone.sync();
      cloud.at('10:10');
      await computer.sync();
      const both = { 'from the computer': '10 min', 'from the phone': 'new' };
      expect(await phone.deck()).toEqual(both);
      expect(await computer.deck()).toEqual(both);
    });

    it('one day behind: still syncs after the access token expires', async () => {
      phone = await createDevice(cloud, { clockError: -DAY });
      await phone.signIn();
      cloud.at('12:30');
      await phone.add('late');
      expect(await phone.sync()).toMatchObject({ success: true });
      await computer.signIn();
      expect(await computer.deck()).toEqual({ late: 'new' });
    });

    it('one day ahead: receives what the others send', async () => {
      phone = await createDevice(cloud, { clockError: DAY });
      await computer.signIn();
      await phone.signIn();
      cloud.at('10:05');
      await computer.add('unseen');
      await computer.sync();
      cloud.at('10:06');
      await phone.sync();
      expect(await phone.deck()).toEqual({ unseen: 'new' });
    });

    it('one day ahead: does not win over a change made later elsewhere', async () => {
      phone = await createDevice(cloud, { clockError: DAY });
      await computer.signIn();
      await computer.add('stale');
      await computer.sync();
      await phone.signIn();
      cloud.at('10:01');
      phone.state.online = false;
      await phone.gotIt('stale');
      cloud.at('10:05');
      await computer.remove('stale');
      await computer.sync();
      cloud.at('10:10');
      phone.state.online = true;
      await phone.sync();
      cloud.at('10:11');
      await computer.sync();
      expect(await computer.deck()).toEqual({});
      expect(await phone.deck()).toEqual({});
    });
  });

  it('understands a device that still has the version without schedules', async () => {
    await computer.signIn();
    await computer.add('known');
    await computer.add('unknown');
    await computer.gotIt('unknown');
    await computer.sync();
    await phone.signIn();

    // That version only changes the state of a word, and sends back the fields that it does not know.
    cloud.at('10:05');
    const old = (word: string, status: 'active' | 'mastered') => phone.run(() => phone.app.db.words.where({ user_id: phone.owner })
      .and(w => w.word === word).modify({ status, updated_at: new Date(cloud.clock).toISOString(), sync_status: 'pending_sync' }));
    await old('known', 'mastered');
    await old('unknown', 'active');
    await phone.sync();
    await computer.sync();
    expect(await computer.deck()).toEqual({ known: '4 days', unknown: '10 min' });

    // Four days later it is a review like any other, and the first answer brings it to the new version.
    cloud.clock += 4 * DAY;
    await computer.gotIt('known');
    await computer.sync();
    const [known] = await cloud.query(`select status, step, interval_days from public.deckly_words where word = 'known'`);
    expect(known).toEqual({ status: 'active', step: null, interval_days: 8 });
  });

  it('uploads the words that the first version of the app left on the device', async () => {
    // Version 1 of the local database, as published on 2026-08-25: nobody could sign in, so every word was a guest word.
    const old = await createDevice(cloud);
    old.app.db.close();
    await old.run(async () => {
      const Dexie = (await import('dexie')).default;
      Dexie.dependencies.indexedDB = old.disk;
      await Dexie.delete('DecklyDB');
      const v1 = new Dexie('DecklyDB');
      v1.version(1).stores({ words: 'id, user_id, status, is_deleted, sync_status, updated_at' });
      const row = { status: 'active', created_at: '2025-08-25T22:40:00.000Z', updated_at: '2025-08-25T22:40:00.000Z', is_deleted: false };
      await v1.table('words').bulkAdd([
        { ...row, id: crypto.randomUUID(), user_id: 'local-guest', word: 'waiting', sync_status: 'pending_sync' },
        { ...row, id: crypto.randomUUID(), user_id: 'local-guest', word: 'learned', status: 'mastered', sync_status: 'pending_sync' },
        { ...row, id: crypto.randomUUID(), user_id: crypto.randomUUID(), word: 'from another account', sync_status: 'synced' }
      ]);
      v1.close();
      old.storage.setItem('deckly_last_synced_at', '2026-01-01T00:00:00.000Z');
    });
    await old.reopen();
    await old.signIn();
    await old.sync();
    await phone.signIn();
    expect(await phone.deck()).toEqual({ waiting: 'new', learned: '4 days', 'from another account': 'new' });
    const [{ count }] = await cloud.query<{ count: number }>(`select count(*)::int as count from auth.users`);
    expect(count).toBe(1);
  });
});
