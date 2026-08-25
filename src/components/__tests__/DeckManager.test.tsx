import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import DeckManager from '../DeckManager';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

describe('DeckManager', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('renders mastered words and allows restoring back to deck', async () => {
    const item = await wordsRepo.addWord('user-1', 'serendipity');
    await wordsRepo.markMastered(item.id);

    render(<DeckManager userId="user-1" />);

    await waitFor(() => {
      expect(screen.getByText('serendipity')).toBeDefined();
    });

    const restoreBtn = screen.getByTitle(/restore to deck/i);
    fireEvent.click(restoreBtn);

    await waitFor(async () => {
      const updated = await db.words.get(item.id);
      expect(updated?.status).toBe('active');
    });
  });
});
