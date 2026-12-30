/** 'mastered' only comes from the first version of the app. This one reads it as a word that comes back a few days later. */
export type WordStatus = 'active' | 'mastered';
export type SyncStatus = 'synced' | 'pending_sync';

/** When a word comes back to be reviewed. See lib/schedule.ts. */
export interface Schedule {
  /** null: never answered. */
  due_at: string | null;
  /** Days between the last two reviews. 0 while the word is being learned. */
  interval_days: number;
  /** How much the interval grows when the word is remembered. */
  ease: number;
  /** Which of the short waits the word is in. null: it is past them and waits for days. */
  step: number | null;
}

/** The schedule is empty in a word that was never answered. */
export type WordItem = { [K in keyof Schedule]?: Schedule[K] | null } & {
  id: string;
  user_id: string;
  word: string;
  notes?: string | null;
  phonetic?: string | null;
  audio_url?: string | null;
  /** Reference photo URL for the back of the card. '' means the user hid it manually. */
  image_url?: string | null;
  status: WordStatus;
  created_at: string;
  updated_at: string;
  is_deleted: boolean;
  sync_status?: SyncStatus;
};
