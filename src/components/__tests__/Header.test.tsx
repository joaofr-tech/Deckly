import type { ComponentProps } from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Header from '../Header';

const show = (props: Partial<ComponentProps<typeof Header>> = {}) =>
  render(
    <Header
      activeTab="study"
      onTabChange={vi.fn()}
      dueCount={0}
      syncState="synced"
      pendingCount={0}
      onSignOut={vi.fn()}
      onOpenAuth={vi.fn()}
      onManualSync={vi.fn()}
      {...props}
    />
  );
const topBar = () => within(screen.getByRole('banner')).getAllByRole('button').map(button => button.title || button.textContent);

describe('Header', () => {
  it('renders only Recall and Add tabs, due count, and hides Synced when healthy', () => {
    const onTabChange = vi.fn();
    show({ onTabChange, dueCount: 4, userEmail: 'test@example.com' });

    expect(screen.getByText('Deckly')).toBeDefined();
    expect(screen.getByText('Recall')).toBeDefined();
    expect(screen.getByText('Add')).toBeDefined();
    expect(screen.queryByText('Study')).toBeNull();
    expect(screen.queryByText('Deck')).toBeNull();
    expect(screen.getByText('4')).toBeDefined();
    expect(screen.queryByText(/synced/i)).toBeNull();
    expect(screen.getByRole('banner')).toHaveAttribute('data-sync', 'synced');
    expect(topBar()).toEqual(['Deckly', 'Sign out']);

    fireEvent.click(screen.getByRole('button', { name: /^add$/i }));
    expect(onTabChange).toHaveBeenCalledWith('add');
  });

  it('displays offline pending count when offline', () => {
    show({ syncState: 'offline', pendingCount: 3, userEmail: 'test@example.com' });
    expect(screen.getByText(/Offline \(3\)/i)).toBeDefined();
  });

  it('shows a guest only the way to sign in, even with words waiting', () => {
    show({ syncState: 'signed-out', pendingCount: 3 });
    expect(topBar()).toEqual(['Deckly', 'Sign In']);
  });

  it('asks a person whose session ended to sign in again', () => {
    const onManualSync = vi.fn();
    show({ syncState: 'signed-out', pendingCount: 2, userEmail: 'test@example.com', onManualSync });
    fireEvent.click(screen.getByRole('button', { name: /sign in to sync \(2\)/i }));
    expect(onManualSync).toHaveBeenCalledTimes(1);
  });

  it('triggers onSignOut when clicking the sign out button', () => {
    const onSignOut = vi.fn();
    show({ userEmail: 'test@example.com', onSignOut });
    fireEvent.click(screen.getByTitle('Sign out'));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });
});
