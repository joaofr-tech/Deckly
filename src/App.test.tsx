import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import App from './App';

describe('App', () => {
  it('opens on Study with only Study and Add tabs', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Deckly')).toBeDefined();
    });
    const studyTab = screen.getByRole('button', { name: /study/i });
    const addTab = screen.getByRole('button', { name: /^add$/i });
    expect(studyTab).toHaveAttribute('aria-current', 'page');
    expect(addTab).not.toHaveAttribute('aria-current');
    expect(screen.queryByRole('button', { name: /^deck$/i })).toBeNull();
  });
});
