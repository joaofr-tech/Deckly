import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import AddWordForm, { EMPTY_DRAFT, type Draft } from '../AddWordForm';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';
import type { WordItem } from '../../types/word';

function Harness({ words = [] as WordItem[] }) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  return <AddWordForm userId="user-123" words={words} draft={draft} onDraftChange={setDraft} />;
}

describe('AddWordForm', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('flips to the back on Enter, saves word and meaning on the next Enter, and flips back', async () => {
    render(<Harness />);

    const wordInput = screen.getByPlaceholderText(/english word or phrase/i) as HTMLTextAreaElement;
    const meaningInput = screen.getByPlaceholderText(/meaning \(optional\)/i) as HTMLTextAreaElement;

    fireEvent.change(wordInput, { target: { value: 'quarantine' } });
    fireEvent.keyDown(wordInput, { key: 'Enter', code: 'Enter' });

    expect(meaningInput).toBeVisible();
    expect(document.activeElement).toBe(meaningInput);
    expect(await db.words.count()).toBe(0);

    fireEvent.change(meaningInput, { target: { value: 'isolation period' } });
    fireEvent.keyDown(meaningInput, { key: 'Enter', code: 'Enter' });

    await waitFor(async () => {
      const words = await db.words.toArray();
      expect(words.length).toBe(1);
      expect(words[0].word).toBe('quarantine');
      expect(words[0].notes).toBe('isolation period');
    });

    expect(wordInput.value).toBe('');
    expect(meaningInput.value).toBe('');
    expect(document.activeElement).toBe(wordInput);
  });

  it('saves directly from the front when clicking Add word', async () => {
    render(<Harness />);

    const wordInput = screen.getByPlaceholderText(/english word or phrase/i) as HTMLTextAreaElement;
    fireEvent.change(wordInput, { target: { value: 'lucid' } });
    fireEvent.click(screen.getByRole('button', { name: /add word/i }));

    await waitFor(async () => {
      const words = await db.words.toArray();
      expect(words.length).toBe(1);
      expect(words[0].word).toBe('lucid');
      expect(words[0].notes).toBeUndefined();
    });
  });

  it('clears the front on Escape and flips back from the back on Escape', () => {
    render(<Harness />);
    const wordInput = screen.getByPlaceholderText(/english word or phrase/i) as HTMLTextAreaElement;
    const meaningInput = screen.getByPlaceholderText(/meaning \(optional\)/i) as HTMLTextAreaElement;

    fireEvent.change(wordInput, { target: { value: 'draft text' } });
    fireEvent.keyDown(wordInput, { key: 'Enter', code: 'Enter' });
    expect(document.activeElement).toBe(meaningInput);

    fireEvent.keyDown(meaningInput, { key: 'Escape', code: 'Escape' });
    expect(document.activeElement).toBe(wordInput);
    expect(wordInput.value).toBe('draft text');

    fireEvent.keyDown(wordInput, { key: 'Escape', code: 'Escape' });
    expect(wordInput.value).toBe('');
  });

  it('warns quietly when the word already exists', async () => {
    const existing = await wordsRepo.addWord('user-123', 'ubiquitous');
    render(<Harness words={[existing]} />);

    const wordInput = screen.getByPlaceholderText(/english word or phrase/i) as HTMLTextAreaElement;
    fireEvent.change(wordInput, { target: { value: 'UBIQUITOUS' } });

    expect(await screen.findByText(/already in your words/i)).toBeVisible();
  });
});
