import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import App from '../App';
import { db } from '../db/decklyDb';

describe('Deckly Integration', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('allows adding a front-and-back word and studying it on the flip card', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));

    const wordInput = screen.getByPlaceholderText(/english word or phrase/i);
    fireEvent.change(wordInput, { target: { value: 'wanderlust' } });
    fireEvent.keyDown(wordInput, { key: 'Enter', code: 'Enter' });

    const meaningInput = screen.getByPlaceholderText(/meaning \(optional\)/i);
    fireEvent.change(meaningInput, { target: { value: 'strong desire to travel' } });
    fireEvent.keyDown(meaningInput, { key: 'Enter', code: 'Enter' });

    expect(await screen.findByText('wanderlust')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /recall/i }));

    await waitFor(() => {
      expect(screen.getAllByText('wanderlust')[0]).toBeVisible();
    });
    expect(screen.getByText('strong desire to travel')).not.toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /show answer/i }));
    await waitFor(() => {
      expect(screen.getByText('strong desire to travel')).toBeVisible();
    });
  });
});
