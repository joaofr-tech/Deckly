import { useLiveQuery } from 'dexie-react-hooks';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import StudyDeck from '../StudyDeck';
import { db } from '../../db/decklyDb';
import { wordsRepo } from '../../db/wordsRepository';

function LiveStudyDeck({ userId = 'user-1', time = Date.now(), onNavigateToAdd = vi.fn() }) {
  const words = useLiveQuery(() => wordsRepo.getAllWords(userId), [userId]);
  return <StudyDeck userId={userId} words={words} time={time} onNavigateToAdd={onNavigateToAdd} />;
}

describe('StudyDeck', () => {
  beforeEach(async () => {
    await db.words.clear();
  });

  it('shows only "Just Do It." when there are no words', async () => {
    render(<LiveStudyDeck />);
    await waitFor(() => {
      expect(screen.getByText('Just Do It.')).toBeVisible();
    });
    expect(screen.queryByText(/next review/i)).toBeNull();
  });

  it('flips the card to reveal the meaning and shows the Anki intervals on the buttons', async () => {
    await wordsRepo.addWord('user-1', 'serendipity', 'happy accident');

    render(<LiveStudyDeck />);

    await waitFor(() => {
      expect(screen.getAllByText('serendipity')[0]).toBeVisible();
    });
    expect(screen.getByText('happy accident')).not.toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /show answer/i }));

    await waitFor(() => {
      expect(screen.getByText('happy accident')).toBeVisible();
    });
    expect(screen.getByRole('button', { name: /again.*1 min/i })).toBeVisible();
    expect(screen.getByRole('button', { name: /got it.*1 day/i })).toBeVisible();
  });

  it('graduates a new word on the first Got it, repeats on Again, and supports Undo', async () => {
    const item = await wordsRepo.addWord('user-1', 'ephemeral');

    render(<LiveStudyDeck />);

    await waitFor(() => {
      expect(screen.getAllByText('ephemeral')[0]).toBeVisible();
    });

    // Again keeps the word in today's session (1 min wait).
    fireEvent.click(screen.getByRole('button', { name: /show answer/i }));
    fireEvent.click(screen.getByRole('button', { name: /again.*1 min/i }));

    await waitFor(async () => {
      const updated = await db.words.get(item.id);
      expect(updated?.step).toBe(0);
      expect(updated?.interval_days).toBe(0);
      expect(updated?.due_at).toBeTruthy();
    });

    // Got it graduates straight to 1 day (tomorrow) and shows the finished screen.
    fireEvent.click(await screen.findByRole('button', { name: /show answer/i }));
    fireEvent.click(await screen.findByRole('button', { name: /got it.*1 day/i }));

    await waitFor(async () => {
      const graduated = await db.words.get(item.id);
      expect(graduated?.step).toBeNull();
      expect(graduated?.interval_days).toBe(1);
    });
    await waitFor(() => {
      expect(screen.getByText('Just Do It.')).toBeVisible();
      expect(screen.getByText(/next review tomorrow/i)).toBeVisible();
    });

    // Undo brings the card back to step 0 so it can be answered again right away.
    fireEvent.click(screen.getByRole('button', { name: /undo/i }));

    await waitFor(async () => {
      const restored = await db.words.get(item.id);
      expect(restored?.step).toBe(0);
    });

    fireEvent.click(await screen.findByRole('button', { name: /show answer/i }));
    fireEvent.click(await screen.findByRole('button', { name: /got it.*1 day/i }));

    await waitFor(async () => {
      const graduatedAgain = await db.words.get(item.id);
      expect(graduatedAgain?.step).toBeNull();
      expect(graduatedAgain?.interval_days).toBe(1);
    });
  });

  it('shows IPA, Portuguese guide, and listen button on the front without flipping when tapped', async () => {
    const item = await wordsRepo.addWord('user-1', 'pill', 'comprimido');
    await wordsRepo.savePronunciation(item.id, 'pill', '/pɪl/', null);

    render(<LiveStudyDeck />);

    await waitFor(() => {
      expect(screen.getByText('/pɪl/')).toBeVisible();
      expect(screen.getByText('píu')).toBeVisible();
    });

    const listenBtn = screen.getByRole('button', { name: /listen to pill/i });
    expect(listenBtn).toBeVisible();
    fireEvent.click(listenBtn);

    // Clicking the audio button must not flip the card to the meaning side.
    expect(screen.getByText('comprimido')).not.toBeVisible();
  });

  it('shows the reference image on the back above the meaning and allows hiding it', async () => {
    const item = await wordsRepo.addWord('user-1', 'pan', 'panela, frigideira');
    await wordsRepo.saveImage(item.id, 'pan', 'https://upload.wikimedia.org/panela.jpg');

    render(<LiveStudyDeck />);
    await waitFor(() => expect(screen.getAllByText('pan')[0]).toBeVisible());

    fireEvent.click(screen.getByRole('button', { name: /show answer/i }));
    await waitFor(() => {
      const img = screen.getByRole('img', { name: 'pan' });
      expect(img).toBeVisible();
      expect(img).toHaveAttribute('src', 'https://upload.wikimedia.org/panela.jpg');
    });

    fireEvent.click(screen.getByRole('button', { name: /hide image/i }));
    await waitFor(async () => {
      expect(screen.queryByRole('img', { name: 'pan' })).toBeNull();
      expect((await db.words.get(item.id))?.image_url).toBe('');
    });
  });
});
