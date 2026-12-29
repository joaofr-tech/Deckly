import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from './App';

describe('App', () => {
  it('opens on Recall with only Recall and Add tabs', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Deckly')).toBeDefined();
    });
    const recallTab = screen.getByRole('button', { name: /recall/i });
    const addTab = screen.getByRole('button', { name: /^add$/i });
    expect(recallTab).toHaveAttribute('aria-current', 'page');
    expect(addTab).not.toHaveAttribute('aria-current');
    expect(screen.queryByRole('button', { name: /^study$/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /^deck$/i })).toBeNull();
  });
});
