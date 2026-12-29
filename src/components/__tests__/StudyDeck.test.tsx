import { useLiveQuery } from 'dexie-react-hooks';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import StudyDeck from '../StudyDeck';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

function LiveStudyDeck({ userId = 'user-1', time = Date.now(), onNavigateToAdd = vi.fn() }) {
  const words = useLiveQuery(() => wordsRepo.getAllWords(userId), [userId]);
  return <StudyDeck userId={userId} words={words} time={time} onNavigateToAdd={onNavigateToAdd} />;
}

describe('StudyDeck', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('shows only "Just Do It." when there are no words', async () => {
    render(<LiveStudyDeck />);
    await waitFor(() => {
      expect(screen.getByText('Just Do It.')).toBeVisible();
    });
    expect(screen.queryByText(/next review/i)).toBeNull();
  });

  it('flips the card to reveal the meaning and shows the Anki intervals on the buttons', async () => {
    await wordsRepo.addWord('user-1', 'serendipity', 'happy accident');

    render(<LiveStudyDeck />);

    await waitFor(() => {
      expect(screen.getAllByText('serendipity')[0]).toBeVisible();
    });
    expect(screen.getByText('happy accident')).not.toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /show answer/i }));

    await waitFor(() => {
      expect(screen.getByText('happy accident')).toBeVisible();
    });
    expect(screen.getByRole('button', { name: /again.*1 min/i })).toBeVisible();
    expect(screen.getByRole('button', { name: /got it.*10 min/i })).toBeVisible();
  });

  it('schedules the word with spaced repetition, graduates after the learning steps, and supports Undo', async () => {
    const item = await wordsRepo.addWord('user-1', 'ephemeral');

    render(<LiveStudyDeck />);

    await waitFor(() => {
      expect(screen.getAllByText('ephemeral')[0]).toBeVisible();
    });

    // First Got it: moves to step 1 (10 min wait).
    fireEvent.click(screen.getByRole('button', { name: /show answer/i }));
    fireEvent.click(screen.getByRole('button', { name: /got it.*10 min/i }));

    await waitFor(async () => {
      const updated = await db.words.get(item.id);
      expect(updated?.step).toBe(1);
      expect(updated?.interval_days).toBe(0);
      expect(updated?.due_at).toBeTruthy();
    });

    // Second Got it: graduates to 1 day (tomorrow) and shows the finished screen.
    fireEvent.click(await screen.findByRole('button', { name: /show answer/i }));
    fireEvent.click(await screen.findByRole('button', { name: /got it.*1 day/i }));

    await waitFor(async () => {
      const graduated = await db.words.get(item.id);
      expect(graduated?.step).toBeNull();
      expect(graduated?.interval_days).toBe(1);
    });
    await waitFor(() => {
      expect(screen.getByText('Just Do It.')).toBeVisible();
      expect(screen.getByText(/next review tomorrow/i)).toBeVisible();
    });

    // Undo brings the card back to step 1 so it can be answered again right away.
    fireEvent.click(screen.getByRole('button', { name: /undo/i }));

    await waitFor(async () => {
      const restored = await db.words.get(item.id);
      expect(restored?.step).toBe(1);
    });

    fireEvent.click(await screen.findByRole('button', { name: /show answer/i }));
    fireEvent.click(await screen.findByRole('button', { name: /got it.*1 day/i }));

    await waitFor(async () => {
      const graduatedAgain = await db.words.get(item.id);
      expect(graduatedAgain?.step).toBeNull();
      expect(graduatedAgain?.interval_days).toBe(1);
    });
  });
});
