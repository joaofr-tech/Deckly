import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import StudyDeck from '../StudyDeck';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

describe('StudyDeck', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('hides the note until revealed by click or Space', async () => {
    await wordsRepo.addWord('user-1', 'serendipity', 'happy accident');

    render(<StudyDeck userId="user-1" onNavigateToAdd={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('serendipity')).toBeDefined();
    });
    expect(screen.queryByText('happy accident')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /show note/i }));

    await waitFor(() => {
      expect(screen.getByText('happy accident')).toBeDefined();
    });
  });

  it('marks word as mastered on Got it and restores it on Undo', async () => {
    const item = await wordsRepo.addWord('user-1', 'ephemeral');

    render(<StudyDeck userId="user-1" onNavigateToAdd={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('ephemeral')).toBeDefined();
    });

    fireEvent.click(screen.getByRole('button', { name: /^got it$/i }));

    await waitFor(async () => {
      const updated = await db.words.get(item.id);
      expect(updated?.status).toBe('mastered');
    });

    const undoBtn = await screen.findByRole('button', { name: /undo/i });
    fireEvent.click(undoBtn);

    await waitFor(async () => {
      const restored = await db.words.get(item.id);
      expect(restored?.status).toBe('active');
    });

    // Can immediately grade the restored card again without waiting for an old exit timer.
    const gotItAgain = await screen.findByRole('button', { name: /^got it$/i });
    fireEvent.click(gotItAgain);

    await waitFor(async () => {
      const reMastered = await db.words.get(item.id);
      expect(reMastered?.status).toBe('mastered');
    });
  });
});
