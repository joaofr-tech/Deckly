import { useLiveQuery } from 'dexie-react-hooks';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import WordList from '../WordList';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

const NOW = new Date(2026, 0, 5, 10, 0).getTime();

function LiveWordList({ userId = 'user-1', time = NOW }) {
  const words = useLiveQuery(() => wordsRepo.getAllWords(userId), [userId]);
  return <WordList userId={userId} words={words} time={time} />;
}

describe('WordList', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('shows all words with their next review date and count', async () => {
    await wordsRepo.addWord('user-1', 'resilient', 'recovers quickly');
    const scheduled = await wordsRepo.addWord('user-1', 'serendipity');
    await wordsRepo.saveSchedule(scheduled.id, {
      due_at: new Date(2026, 0, 8, 4, 0).toISOString(),
      interval_days: 3,
      ease: 2.5,
      step: null,
    });

    render(<LiveWordList />);

    expect(await screen.findByText('resilient')).toBeVisible();
    expect(screen.getByText('serendipity')).toBeVisible();
    expect(screen.getByText('new')).toBeVisible();
    expect(screen.getByText('in 3 days')).toBeVisible();
    expect(screen.getByRole('heading', { name: /your words 2/i })).toBeVisible();
  });

  it('edits a word and meaning inline', async () => {
    const item = await wordsRepo.addWord('user-1', 'ephemerl', 'old meaning');
    render(<LiveWordList />);

    await screen.findByText('ephemerl');
    fireEvent.click(screen.getByTitle(/edit word/i));

    fireEvent.change(screen.getByLabelText(/edit word/i), { target: { value: 'ephemeral' } });
    fireEvent.change(screen.getByLabelText(/edit meaning/i), { target: { value: 'short-lived' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(async () => {
      const updated = await db.words.get(item.id);
      expect(updated?.word).toBe('ephemeral');
      expect(updated?.notes).toBe('short-lived');
    });
  });

  it('confirms deletion inline and allows undoing it', async () => {
    const item = await wordsRepo.addWord('user-1', 'obsolete');
    render(<LiveWordList />);

    await screen.findByText('obsolete');
    fireEvent.click(screen.getByTitle(/delete word/i));
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));

    await waitFor(async () => {
      expect((await db.words.get(item.id))?.is_deleted).toBe(true);
    });

    fireEvent.click(await screen.findByRole('button', { name: /undo/i }));

    await waitFor(async () => {
      expect((await db.words.get(item.id))?.is_deleted).toBe(false);
    });
  });

  it('shows search once there are 8 words and filters by word or meaning', async () => {
    for (let i = 1; i <= 7; i++) await wordsRepo.addWord('user-1', `word-${i}`);
    await wordsRepo.addWord('user-1', 'candid', 'honest and direct');

    render(<LiveWordList />);

    const search = await screen.findByPlaceholderText('Search');
    fireEvent.change(search, { target: { value: 'honest' } });
    expect(screen.getByText('candid')).toBeVisible();
    expect(screen.queryByText('word-1')).toBeNull();
  });
});
