import { openModal } from '@/nav';

import { isAdHoc, type Occurrence } from './occurrences';

const sheet = (path: string, params: Record<string, string>) => openModal(`${path}?${new URLSearchParams(params)}`);

export const openSession = (o: Occurrence) => sheet('/session', { key: o.key, date: o.date });
export const openComplete = (o: Occurrence) => sheet('/log', { eventKey: o.key, date: o.date });
/** Tap on a calendar item: sessions open their detail, an ad hoc lesson opens for editing. */
export const openItem = (o: Occurrence) => (isAdHoc(o) ? sheet('/log', { lessonId: o.key }) : openSession(o));
/** The log sheet on `date` (a future date plans instead of logging); `time` ('HH:MM') prefills the start. */
export const openLogAt = (date: string, time?: string) => sheet('/log', { date, ...(time && { time }) });
