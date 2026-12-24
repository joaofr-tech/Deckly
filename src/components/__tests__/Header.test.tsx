import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Header from '../Header';

describe('Header', () => {
  it('renders tab buttons, active count, and triggers onTabChange', () => {
    const onTabChange = vi.fn();
    const onToggleTheme = vi.fn();
    render(
      <Header
        activeTab="study"
        onTabChange={onTabChange}
        activeCount={4}
        syncState="synced"
        pendingCount={0}
        userEmail="test@example.com"
        theme="light"
        onToggleTheme={onToggleTheme}
        onLogout={vi.fn()}
        onOpenAuth={vi.fn()}
      />
    );

    expect(screen.getByText('Deckly')).toBeDefined();
    expect(screen.getByText('Study')).toBeDefined();
    expect(screen.getByText('Add')).toBeDefined();
    expect(screen.getByText('Deck')).toBeDefined();
    expect(screen.getByText('4')).toBeDefined();
    expect(screen.getByText(/Synced/i)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));
    expect(onTabChange).toHaveBeenCalledWith('add');

    fireEvent.click(screen.getByRole('button', { name: /switch to dark mode/i }));
    expect(onToggleTheme).toHaveBeenCalledTimes(1);
  });

  it('displays offline pending count when offline', () => {
    render(
      <Header
        activeTab="study"
        onTabChange={vi.fn()}
        syncState="offline"
        pendingCount={3}
        userEmail={null}
        theme="light"
        onToggleTheme={vi.fn()}
        onLogout={vi.fn()}
        onOpenAuth={vi.fn()}
      />
    );

    expect(screen.getByText(/Offline \(3\)/i)).toBeDefined();
  });
});
