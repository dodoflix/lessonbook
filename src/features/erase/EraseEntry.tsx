import { useState } from 'react';

import { useT } from '@/i18n';
import { Button } from '@/ui/kit';

import { EraseSheet } from './EraseSheet';

/** The "Delete data" button for Settings → Data; it owns the sheet it opens. */
export function EraseEntry() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button kind="danger" icon="trash-2" label={t('settings.erase.open')} onClick={() => setOpen(true)} />
      {open ? <EraseSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}
