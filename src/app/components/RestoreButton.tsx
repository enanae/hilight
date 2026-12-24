import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import { Icon } from './Icon';

/** Restore from backup: opens the device's file picker and puts the words in the file back. */
export function RestoreButton(): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const open = async (field: HTMLInputElement) => {
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    // Asked for only now: they bring the reader's code, which the start page's first download leaves out.
    const [{ openCopyFile }, { changeLanguage }] = await Promise.all([import('../copies'), import('../book-language')]);
    await openCopyFile(file, changeLanguage);
  };
  return (
    <div class="start-back">
      <button type="button" class="btn-secondary btn-small start-back-button" onClick={() => input.current?.click()}>
        Restore from backup
        <Icon name="chevron-right" class="btn-arrow" />
      </button>
      <input ref={input} type="file" class="backup-open-input" aria-label="Choose a backup file" accept=".json" hidden onChange={(e) => void open(e.currentTarget)} />
    </div>
  );
}
