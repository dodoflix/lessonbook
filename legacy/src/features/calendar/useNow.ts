import { useEffect, useState } from 'react';

import { nowTime, today } from '@/domain/dates';

/** Wall clock that re-renders when the minute changes (checked every `intervalMs`). */
export function useNow(intervalMs = 20_000) {
  const [now, setNow] = useState(() => ({ date: today(), time: nowTime() }));
  useEffect(() => {
    const id = setInterval(() => {
      const next = { date: today(), time: nowTime() };
      setNow((p) => (p.date === next.date && p.time === next.time ? p : next));
    }, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
