import type { t as Translate } from '@/i18n';

import type { SyncErrorCode } from './types';

/** Error in the teacher's language, with what to do about it. */
export function syncErrorText(t: typeof Translate, code: SyncErrorCode): { message: string; hint: string } {
  switch (code) {
    case 'offline':
      return { message: t('settings.sync.errors.offline.message'), hint: t('settings.sync.errors.offline.hint') };
    case 'auth':
      return { message: t('settings.sync.errors.auth.message'), hint: t('settings.sync.errors.auth.hint') };
    case 'scope':
      return { message: t('settings.sync.errors.scope.message'), hint: t('settings.sync.errors.scope.hint') };
    case 'wiped':
      return { message: t('settings.sync.errors.wiped.message'), hint: t('settings.sync.errors.wiped.hint') };
    case 'server':
      return { message: t('settings.sync.errors.server.message'), hint: t('settings.sync.errors.server.hint') };
    default:
      return { message: t('settings.sync.errors.unknown.message'), hint: t('settings.sync.errors.unknown.hint') };
  }
}

/** "just now", "2 min ago", "3 h ago", "2 d ago" in the active language. */
export function agoText(t: typeof Translate, at: number, now = Date.now()): string {
  const min = Math.max(0, Math.floor((now - at) / 60_000));
  if (min < 1) return t('settings.sync.ago.now');
  if (min < 60) return t('settings.sync.ago.minutes', { count: min });
  if (min < 60 * 24) return t('settings.sync.ago.hours', { count: Math.floor(min / 60) });
  return t('settings.sync.ago.days', { count: Math.floor(min / 1440) });
}
