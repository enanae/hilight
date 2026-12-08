/**
 * What a backup holds, and whether the app reminds the reader to save one (story KW15). The choices live in Settings
 * (Settings hold choices only); saving and opening backups live in Backups.
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

export const BACKUP_REMIND_KEY = 'hilight-backup-remind';
export const BACKUP_NOTES_KEY = 'hilight-backup-notes';
export const BACKUP_TIMES_KEY = 'hilight-backup-times';

/** Remind me to back up: on unless the reader turned it off. */
export const backupRemind = signal(readStored(BACKUP_REMIND_KEY) !== 'off');
/** A backup holds the reader's notes on words and phrases: on unless turned off. */
export const backupNotes = signal(readStored(BACKUP_NOTES_KEY) !== 'off');
/** A backup holds the reading log's times (when and how long each sitting was): on unless turned off. */
export const backupTimes = signal(readStored(BACKUP_TIMES_KEY) !== 'off');

effect(() => void writeStored(BACKUP_REMIND_KEY, backupRemind.value ? 'on' : 'off'));
effect(() => void writeStored(BACKUP_NOTES_KEY, backupNotes.value ? 'on' : 'off'));
effect(() => void writeStored(BACKUP_TIMES_KEY, backupTimes.value ? 'on' : 'off'));
