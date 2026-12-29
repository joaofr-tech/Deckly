import { useEffect, useState } from 'react';
import { now } from './serverClock';

/** The time, renewed every minute and when the app comes back to the screen. */
export function useNow(): number {
  const [time, setTime] = useState(now);

  useEffect(() => {
    const update = () => setTime(now());
    const timer = setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return time;
}
