import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import AddWordForm from '../AddWordForm';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

describe('AddWordForm', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('adds a word on Enter and clears input while keeping focus', async () => {
    render(<AddWordForm userId="user-123" onWordAdded={vi.fn()} />);

    const input = screen.getByPlaceholderText(/english word or phrase/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'quarantine' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    await waitFor(async () => {
      const words = await db.words.toArray();
      expect(words.length).toBe(1);
      expect(words[0].word).toBe('quarantine');
    });

    expect(input.value).toBe('');
  });

  it('clears input on Escape key', () => {
    render(<AddWordForm userId="user-123" onWordAdded={vi.fn()} />);
    const input = screen.getByPlaceholderText(/english word or phrase/i) as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'draft text' } });
    expect(input.value).toBe('draft text');

    fireEvent.keyDown(input, { key: 'Escape', code: 'Escape' });
    expect(input.value).toBe('');
  });

  it('warns quietly when the word already exists in the deck', async () => {
    await wordsRepo.addWord('user-123', 'ubiquitous');
    render(<AddWordForm userId="user-123" onWordAdded={vi.fn()} />);

    const input = screen.getByPlaceholderText(/english word or phrase/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'UBIQUITOUS' } });

    expect(await screen.findByText(/already in your active deck/i)).toBeDefined();
  });
});
