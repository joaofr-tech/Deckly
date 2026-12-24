import { execSync } from 'node:child_process';
import { defineConfig } from '@playwright/test';

// Tests a build of this code with the local server (supabase start).
// With DECKLY_URL, DECKLY_EMAIL and DECKLY_PASSWORD, tests a published site with an account that already exists there.
const published = process.env.DECKLY_URL;
const local = published ? null : JSON.parse(execSync('supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
if (local) process.env.MAIL_URL = local.MAILPIT_URL ?? local.INBUCKET_URL;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: published ? 1 : 3,
  use: { baseURL: published ?? 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  webServer: local ? {
    command: 'npx vite build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    env: { VITE_SUPABASE_URL: local.API_URL, VITE_SUPABASE_ANON_KEY: local.PUBLISHABLE_KEY ?? local.ANON_KEY }
  } : undefined
});
