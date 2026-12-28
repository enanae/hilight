/**
 * Data (story S8), as jobs rather than a list of what is stored (49 simulated readers, 25 Dec 2026: "it's not easy to
 * understand the data section"): Backup, Storage and privacy, Undo or delete. Each row has a picture, a plain name and a
 * line with what is so now, and opens a page of its own.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { deviceNoun } from '../../../device-kind';
import { copySavedVersion, lastCopySaved } from '../../backup-tally';
import { backupNotes, backupRemind } from '../../backup-settings';
import { backupHolds, lastBackupLine, nothingToBackUp, sinceBackupLine, useNoteCount } from '../../backup-status';
import type { SettingsPage } from '../../settings-book';
import { sizeText } from '../../size-text';
import { roomText, spaceUse, type SpaceUse } from '../../space';
import { language, vocabularyVersion } from '../../state';
import { totalWords, useWordsByLanguage } from '../../words-by-language';
import { useLastChange } from '../copies/RecentChanges';
import { backUpIcon } from '../back-up-icon';
import { Icon } from '../Icon';
import { PlacedMessage } from '../PlacedMessage';
import { backUp } from './BackupPages';
import { looksUpOwnDictionary } from './DictionaryChoices';
import { CardSection, FactRow, SmallAction } from './parts';

interface GoesTo {
  onGo(page: SettingsPage): void;
}

export function DataPage({ onGo }: GoesTo): JSX.Element {
  return (
    <div class="book-page-body settings-rows">
      <BackupCard onGo={onGo} />
      <CardSection title="Storage and privacy">
        <StorageRow onGo={onGo} />
        <PrivacyRow onGo={onGo} />
      </CardSection>
      <CardSection title="Undo or delete">
        <RecentChangesRow onGo={onGo} />
        <FactRow icon="trash" label="Reset or delete" hint="Set words back to Unknown, or delete everything" onClick={() => onGo('reset')} />
      </CardSection>
    </div>
  );
}

function BackupCard({ onGo }: GoesTo): JSX.Element {
  // Read so that the lines follow a backup made and every change of level.
  void copySavedVersion.value;
  void vocabularyVersion.value;
  const neverBackedUp = lastCopySaved() === undefined;
  const languages = useWordsByLanguage(neverBackedUp);
  const words = languages && totalWords(languages);
  const notes = useNoteCount();
  return (
    <CardSection title="Backup">
      <div class="settings-row-block">
        <div>
          <p class="block-text">{lastBackupLine()}</p>
          <p class="settings-row-hint since-backup">{sinceBackupLine(words) ?? '\u00a0'}</p>
        </div>
        <div class="settings-row-actions">
          <SmallAction disabled={nothingToBackUp(words)} onClick={backUp('copy')}>
            <Icon name={backUpIcon()} size={18} />
            Back up now
          </SmallAction>
        </div>
        <PlacedMessage place="data" itemKey="copy" class="data-row-message" />
      </div>
      <FactRow icon="to-device" label="Move to another device" hint={`Send your ${backupHolds(notes)} to it`} onClick={() => onGo('move')} />
      <FactRow icon="import" label="Restore from backup" hint="Choose a file that you saved earlier" onClick={() => onGo('restore')} />
      <FactRow
        icon="settings"
        label="Backup options"
        hint={`Reminder ${backupRemind.value ? 'on' : 'off'} · Notes ${backupNotes.value ? 'included' : 'not included'}`}
        onClick={() => onGo('backup-options')}
      />
    </CardSection>
  );
}

function StorageRow({ onGo }: GoesTo): JSX.Element {
  const [use, setUse] = useState<SpaceUse | null>(null);
  useEffect(() => {
    void spaceUse().then(setUse);
  }, []);
  // The line keeps its room while the browser is asked, and where it does not say.
  const line = use ? `HiLight uses ${sizeText(use.usage)}. ${roomText(use)}` : `What HiLight keeps on this ${deviceNoun()}`;
  return <FactRow icon="storage" label="Storage" hint={line} onClick={() => onGo('storage')} />;
}

function PrivacyRow({ onGo }: GoesTo): JSX.Element {
  // "your dictionary" only once a link is saved: until then words still go to Wiktionary (F-039).
  const dictionary = looksUpOwnDictionary(language.value) ? 'your dictionary' : 'Wiktionary';
  return <FactRow icon="privacy" label="Privacy" hint={`HiLight looks up words from your book in ${dictionary}. Your books and notes stay on this ${deviceNoun()}.`} onClick={() => onGo('privacy')} />;
}

function RecentChangesRow({ onGo }: GoesTo): JSX.Element {
  const last = useLastChange();
  const line = last === undefined ? '\u00a0' : last === null ? 'Nothing to undo' : `Last change: ${last}`;
  return <FactRow icon="undo" label="Undo recent changes" hint={line} onClick={() => onGo('changes')} />;
}
