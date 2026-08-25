import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from './App';

describe('App', () => {
  it('renders Deckly header and navigation', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Deckly')).toBeDefined();
    });
    expect(screen.getByRole('button', { name: /study/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /add words/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /mastered/i })).toBeDefined();
  });
});
