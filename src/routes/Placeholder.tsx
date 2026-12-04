import { Screen, Sheet, type SectionKey } from '@/ui/kit';
import { closeModal } from '@/nav';

/** Stand-in page until its owner slice lands (see README.md). Replace the whole file's body, keep the export name. */
export function PagePlaceholder({ name, section }: { name: string; section?: SectionKey }) {
  return (
    <Screen title={name} section={section}>
      <p>{name}</p>
    </Screen>
  );
}

/** Stand-in sheet until its owner slice lands. */
export function SheetPlaceholder({ name }: { name: string }) {
  return (
    <Sheet title={name} onClose={closeModal}>
      <p>{name}</p>
    </Sheet>
  );
}
