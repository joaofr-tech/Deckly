// The newest change of a word wins, so every device has to tell the time in the same way: the server's.

const KEY = 'deckly_clock_error_ms';
const NORMAL_ERROR_MS = 5_000; // smaller differences are network delay, not a wrong clock

let clockError = Number(localStorage.getItem(KEY)) || 0;

/** The current time, corrected when this device's clock is wrong. */
export const now = () => Date.now() - clockError;

/** Compares this device's clock with the time on an answer of the server. */
export function checkClock(response: Response, sentAt: number) {
  const serverTime = Date.parse(response.headers.get('date') ?? '');
  const receivedAt = Date.now();
  if (Number.isNaN(serverTime) || receivedAt - sentAt > NORMAL_ERROR_MS) return;

  const error = Math.round((sentAt + receivedAt) / 2 - serverTime);
  clockError = Math.abs(error) > NORMAL_ERROR_MS ? error : 0;
  localStorage.setItem(KEY, String(clockError));
}
