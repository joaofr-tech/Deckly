import { describe, it, expect, beforeEach } from 'vitest';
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

  it('updates word status to mastered', async () => {
    const item = await wordsRepo.addWord('test-user', 'ephemeral');
    await wordsRepo.markMastered(item.id);

    const updated = await db.words.get(item.id);
    expect(updated?.status).toBe('mastered');
    expect(updated?.sync_status).toBe('pending_sync');
  });

  it('re-queues word (keeps active)', async () => {
    const item = await wordsRepo.addWord('test-user', 'resilience');
    await wordsRepo.requeueWord(item.id);

    const updated = await db.words.get(item.id);
    expect(updated?.status).toBe('active');
  });

  it('soft deletes and restores a word', async () => {
    const item = await wordsRepo.addWord('test-user', 'obsolete');
    await wordsRepo.deleteWord(item.id);

    const updated = await db.words.get(item.id);
    expect(updated?.is_deleted).toBe(true);
    expect(updated?.sync_status).toBe('pending_sync');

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
