import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import DeckManager from '../DeckManager';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

describe('DeckManager', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('shows separate accurate counts for Active and Mastered and restores mastered words', async () => {
    await wordsRepo.addWord('user-1', 'resilient', 'recovers quickly');
    await wordsRepo.addWord('user-1', 'candid');
    const mastered = await wordsRepo.addWord('user-1', 'serendipity');
    await wordsRepo.markMastered(mastered.id);

    render(<DeckManager userId="user-1" />);

    const activeTab = await screen.findByRole('tab', { name: /active/i });
    const masteredTab = screen.getByRole('tab', { name: /mastered/i });
    await waitFor(() => {
      expect(activeTab.textContent).toContain('2');
      expect(masteredTab.textContent).toContain('1');
    });

    fireEvent.click(masteredTab);

    await waitFor(() => {
      expect(screen.getByText('serendipity')).toBeDefined();
    });

    fireEvent.click(screen.getByTitle(/restore to deck/i));

    await waitFor(async () => {
      const updated = await db.words.get(mastered.id);
      expect(updated?.status).toBe('active');
    });
  });

  it('edits a word and note inline', async () => {
    const item = await wordsRepo.addWord('user-1', 'ephemerl', 'old note');
    render(<DeckManager userId="user-1" />);

    await screen.findByText('ephemerl');
    fireEvent.click(screen.getByTitle(/edit word/i));

    fireEvent.change(screen.getByLabelText(/edit word/i), { target: { value: 'ephemeral' } });
    fireEvent.change(screen.getByLabelText(/edit note/i), { target: { value: 'short-lived' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(async () => {
      const updated = await db.words.get(item.id);
      expect(updated?.word).toBe('ephemeral');
      expect(updated?.notes).toBe('short-lived');
    });
  });

  it('confirms deletion inline and allows undoing it', async () => {
    const item = await wordsRepo.addWord('user-1', 'obsolete');
    render(<DeckManager userId="user-1" />);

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
});
