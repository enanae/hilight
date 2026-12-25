/** The pages one step in from Backup, on Settings' Data tab: moving to another device, restoring, options, and undoing recent changes. */
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import { deviceNoun } from '../../../device-kind';
import { backupNotes, backupRemind, backupTimes } from '../../backup-settings';
import { useNoteCount } from '../../backup-status';
import { openCopyFile } from '../../copies';
import { formatCount } from '../../format';
import { whileWorking } from '../../while-working';
import { MoveSteps, moveButtonName } from '../copies/MoveSteps';
import { RecentChanges } from '../copies/RecentChanges';
import { UpdateCopiesSection } from '../copies/UpdateCopies';
import { PlacedMessage } from '../PlacedMessage';
import { TickRow } from './parts';

/** An onClick that makes a backup and says what became of it at `key`, a place on one of these pages or on Data. */
export const backUp = (key: string): ((event: MouseEvent) => void) => whileWorking(() => import('../../backup').then((m) => m.saveCopy({ place: 'data', key })));

export function MovePage(): JSX.Element {
  const notes = useNoteCount();
  return (
    <div class="book-page-body settings-rows">
      <div class="card-section-card">
        <div class="settings-row-block">
          <MoveSteps />
          {!backupNotes.value && notes !== null && notes > 0 && (
            <p class="settings-row-hint">{`Your ${notes === 1 ? 'note is' : `${formatCount(notes)} notes are`} left out. To include ${notes === 1 ? 'it' : 'them'}, go to “Backup options”.`}</p>
          )}
          <button type="button" class="btn btn-primary block-button" onClick={backUp('move')}>
            {moveButtonName()}
          </button>
          <PlacedMessage place="data" itemKey="move" class="data-row-message" />
        </div>
      </div>
    </div>
  );
}

export function RestorePage(): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const open = (field: HTMLInputElement) => {
    const file = field.files?.[0];
    field.value = '';
    if (file) void openCopyFile(file);
  };
  return (
    <div class="book-page-body settings-rows">
      <div class="card-section-card">
        <div class="settings-row-block">
          <p class="block-text">Choose the file that HiLight saved when you backed up. HiLight first shows what is in it, and changes nothing until you agree.</p>
          <button type="button" class="btn btn-primary block-button" onClick={() => input.current?.click()}>
            Choose a backup file
          </button>
          <input ref={input} type="file" class="backup-open-input" aria-label="Choose a backup file to restore" accept=".json" hidden onChange={(event) => open(event.currentTarget)} />
        </div>
      </div>
      <UpdateCopiesSection />
    </div>
  );
}

export function BackupOptionsPage(): JSX.Element {
  const noun = deviceNoun();
  return (
    <div class="book-page-body settings-rows">
      <div class="card-section-card">
        <TickRow label="Remind me to back up" hint="A reminder once a week, when you have changed many words" checked={backupRemind.value} onChange={(on) => (backupRemind.value = on)} />
        <TickRow
          label="Include my notes"
          hint={backupNotes.value ? 'The notes you wrote on words and phrases' : `Your notes stay on this ${noun}, but they will not be in the backup.`}
          checked={backupNotes.value}
          onChange={(on) => (backupNotes.value = on)}
        />
        <TickRow
          label="Include my reading log"
          hint={backupTimes.value ? 'A record of when you read, and for how long' : `Your reading log stays on this ${noun}, but it will not be in the backup.`}
          checked={backupTimes.value}
          onChange={(on) => (backupTimes.value = on)}
        />
      </div>
    </div>
  );
}

export function RecentChangesPage(): JSX.Element {
  return (
    <div class="book-page-body settings-rows">
      <div class="card-section-card">
        <div class="settings-row-block">
          <RecentChanges all />
        </div>
      </div>
    </div>
  );
}
