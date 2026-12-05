import { useEffect, useState } from 'react';

import { openDb, useDbStatus } from '@/db/db';
import { loadSettings } from '@/db/settings';
import { restoreOnboarded } from '@/features/onboarding/state';
import { restoreLock } from '@/features/privacy/lock';
import { restoreLanguage } from '@/i18n';
import { renewAtBoot, startSync } from '@/sync/manager';

let booted = false;
let boot: Promise<void> | null = null;

/** Open the database and load device-local state once; a failed open can be retried. */
export function bootApp(): Promise<void> {
  boot ??= openDb()
    .then(() => Promise.all([restoreLanguage(), restoreOnboarded(), restoreLock(), loadSettings()]))
    .then(renewAtBoot) // an expiring Google token is renewed here, behind the loading screen (the page leaves and returns to this URL)
    .then(() => {
      booted = true;
      void startSync();
    })
    .catch(() => {
      boot = null; // the status store already carries the error
    });
  return boot;
}

/** 'ready' once the DB is open and device state restored; the other values select the gate screen. */
export function useBoot(): 'loading' | 'locked' | 'error' | 'ready' {
  const { state } = useDbStatus();
  const [ready, setReady] = useState(booted);
  useEffect(() => {
    let alive = true;
    void bootApp().then(() => alive && setReady(booted));
    return () => {
      alive = false;
    };
  }, []);
  if (state === 'locked' || state === 'error') return state;
  return state === 'ready' && ready ? 'ready' : 'loading';
}
