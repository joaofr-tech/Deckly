import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import App from '../App';
import { db } from '../db/decklyDb';

describe('Deckly Integration', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('allows adding a word and seeing it in the study deck', async () => {
    render(<App />);

    // Navigate to Add Words tab
    fireEvent.click(screen.getByRole('button', { name: /add words/i }));

    const input = screen.getByPlaceholderText(/type english word/i);
    fireEvent.change(input, { target: { value: 'wanderlust' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    // Navigate to Study tab
    fireEvent.click(screen.getByRole('button', { name: /study/i }));

    await waitFor(() => {
      expect(screen.getByText('wanderlust')).toBeDefined();
    });
  });
});
