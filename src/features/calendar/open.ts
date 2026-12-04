import { openModal } from '@/nav';

import type { Occurrence } from './occurrences';

const sheet = (path: string, params: Record<string, string>) => openModal(`${path}?${new URLSearchParams(params)}`);

export const openSession = (o: Occurrence) => sheet('/session', { key: o.key, date: o.date });
export const openComplete = (o: Occurrence) => sheet('/log', { eventKey: o.key, date: o.date });
/** New session sheet; `time` ('HH:MM') prefills the start. */
export const openSchedule = (date: string, time?: string) => sheet('/session', { new: '1', date, ...(time && { time }) });
