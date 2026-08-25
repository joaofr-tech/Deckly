import { describe, it, expect, vi, beforeEach } from 'vitest';
import { syncEngine } from '../syncEngine';
import { wordsRepo } from '../../db/wordsRepository';
import { db } from '../../db/decklyDb';

vi.mock('../../lib/supabaseClient', () => ({
  supabase: {
    from: vi.fn(() => ({
      upsert: vi.fn().mockResolvedValue({ error: null }),
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          gt: vi.fn().mockResolvedValue({
            data: [],
            error: null
          })
        }))
      }))
    }))
  }
}));

describe('syncEngine', () => {
  beforeEach(async () => {
    await db.words.clear();
    localStorage.clear();
  });

  it('pushes pending local words to Supabase and marks them synced', async () => {
    const word = await wordsRepo.addWord('test-user-id', 'ephemeral', 'short lived');
    expect(word.sync_status).toBe('pending_sync');

    const result = await syncEngine.syncAll('test-user-id');
    expect(result.success).toBe(true);

    const updated = await db.words.get(word.id);
    expect(updated?.sync_status).toBe('synced');
  });
});
