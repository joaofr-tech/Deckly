import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Header from '../Header';

describe('Header', () => {
  it('renders tab buttons and triggers onTabChange', () => {
    const onTabChange = vi.fn();
    render(
      <Header
        activeTab="study"
        onTabChange={onTabChange}
        syncState="synced"
        pendingCount={0}
        userEmail="test@example.com"
        onLogout={vi.fn()}
        onOpenAuth={vi.fn()}
      />
    );

    expect(screen.getByText('Deckly')).toBeDefined();
    expect(screen.getByText('Study')).toBeDefined();
    expect(screen.getByText('Add Words')).toBeDefined();
    expect(screen.getByText(/Synced/i)).toBeDefined();

    fireEvent.click(screen.getByText('Add Words'));
    expect(onTabChange).toHaveBeenCalledWith('add');
  });

  it('displays offline pending count when offline', () => {
    render(
      <Header
        activeTab="study"
        onTabChange={vi.fn()}
        syncState="offline"
        pendingCount={3}
        userEmail={null}
        onLogout={vi.fn()}
        onOpenAuth={vi.fn()}
      />
    );

    expect(screen.getByText(/Offline \(3\)/i)).toBeDefined();
  });
});
