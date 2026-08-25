import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import StudyDeck from '../StudyDeck';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

describe('StudyDeck', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('renders active word on card', async () => {
    await wordsRepo.addWord('user-1', 'serendipity', 'happy accident');

    render(<StudyDeck userId="user-1" onNavigateToAdd={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('serendipity')).toBeDefined();
      expect(screen.getByText(/happy accident/i)).toBeDefined();
    });
  });

  it('marks word as mastered when Learn button is clicked', async () => {
    const item = await wordsRepo.addWord('user-1', 'ephemeral');

    render(<StudyDeck userId="user-1" onNavigateToAdd={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('ephemeral')).toBeDefined();
    });

    const learnBtn = screen.getByRole('button', { name: /^learn$/i });
    fireEvent.click(learnBtn);

    await waitFor(async () => {
      const updated = await db.words.get(item.id);
      expect(updated?.status).toBe('mastered');
    });
  });
});
