import { describe, it, expect, beforeEach } from 'vitest';
import { answer, scheduleOf } from '../../lib/schedule';
import { db } from '../decklyDb';
import { wordsRepo } from '../wordsRepository';

describe('wordsRepository', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('adds a word with pending_sync status and client UUID', async () => {
    const item = await wordsRepo.addWord('test-user', 'serendipity', 'found by chance');
    expect(item.id).toBeDefined();
    expect(item.word).toBe('serendipity');
    expect(item.notes).toBe('found by chance');
    expect(item.status).toBe('active');
    expect(item.sync_status).toBe('pending_sync');
    expect(item.is_deleted).toBe(false);

    const saved = await db.words.get(item.id);
    expect(saved?.word).toBe('serendipity');
  });

  it('saves when a word comes back', async () => {
    const item = await wordsRepo.addWord('test-user', 'ephemeral');
    const schedule = answer(item, true, Date.now(), 0);
    await wordsRepo.saveSchedule(item.id, schedule);

    const updated = await db.words.get(item.id);
    expect(updated).toMatchObject({ ...schedule, sync_status: 'pending_sync' });
    expect(Date.parse(updated!.updated_at)).toBeGreaterThan(Date.parse(item.updated_at));
  });

  it('keeps the day of a word that the first version marked as mastered when something else in it changes', async () => {
    const item = await wordsRepo.addWord('test-user', 'resilience');
    await db.words.update(item.id, { status: 'mastered', updated_at: '2026-01-05T12:00:00.000Z' });
    const before = scheduleOf((await db.words.get(item.id))!);

    await wordsRepo.updateWord(item.id, 'resilience', 'getting back up');
    const updated = await db.words.get(item.id);
    expect(updated).toMatchObject({ ...before, status: 'active', notes: 'getting back up' });
    expect(scheduleOf(updated!)).toEqual(before);
  });

  it('soft deletes and restores a word', async () => {
    const item = await wordsRepo.addWord('test-user', 'obsolete');
    await wordsRepo.deleteWord(item.id);

    const updated = await db.words.get(item.id);
    expect(updated?.is_deleted).toBe(true);
    expect(updated?.sync_status).toBe('pending_sync');
    expect(await wordsRepo.getAllWords('test-user')).toEqual([]);

    await wordsRepo.undoDelete(item.id);
    const restored = await db.words.get(item.id);
    expect(restored?.is_deleted).toBe(false);
    expect(restored?.sync_status).toBe('pending_sync');
  });

  it('updates word text and notes with pending_sync', async () => {
    const item = await wordsRepo.addWord('test-user', 'candd', 'old');
    await wordsRepo.updateWord(item.id, 'candid', 'honest and direct');

    const updated = await db.words.get(item.id);
    expect(updated?.word).toBe('candid');
    expect(updated?.notes).toBe('honest and direct');
    expect(updated?.sync_status).toBe('pending_sync');
  });
});
