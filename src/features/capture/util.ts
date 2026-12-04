import { openModal } from '@/nav';

/** Open the log sheet with query params (`studentId`, `groupId`, `lessonId`, `eventKey`, `date`, `status`). */
export const openLog = (params: Record<string, string> = {}) => openModal(`/log?${new URLSearchParams(params)}`);

/** The next `interval` boundary from now ('10:02' → '10:05'), wrapping past midnight. */
export function defaultTime(interval = 5, now: Date = new Date()): string {
  const m = (Math.ceil((now.getHours() * 60 + now.getMinutes()) / interval) * interval) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
