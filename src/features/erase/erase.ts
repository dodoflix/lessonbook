import { eraseDatabase } from '@/db/db';
import { clearInstallPrefs } from '@/pwa/install';

/**
 * Erase this device: delete the local database (data, settings, PIN record, sync tokens and account hint all live in it), forget the
 * install-hint counters, and reload into onboarding. The service worker and its app-shell cache stay (they hold no user data).
 * Never returns on success (the page navigates away).
 */
export async function eraseThisDevice(): Promise<never> {
  await eraseDatabase();
  clearInstallPrefs();
  window.location.replace(import.meta.env.BASE_URL);
  return new Promise<never>(() => {});
}
