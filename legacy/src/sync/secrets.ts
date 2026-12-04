import { getMeta, setMeta } from '@/db/db';

/** Web has no secure enclave; secrets stay in this browser's local-only `meta` table. */
export const getSecret = (key: string) => getMeta(`secret_${key}`);
export const setSecret = (key: string, value: string | null) => setMeta(`secret_${key}`, value);
