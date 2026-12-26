/**
 * What a backup holds, and whether the app reminds the reader to save one (story KW15). The choices live in Settings
 * (Settings hold choices only); saving and opening backups live in Backups.
 */
import { keptSetting, onOrOff } from '../kept-setting';

export const BACKUP_REMIND_KEY = 'hilight-backup-remind';
export const BACKUP_NOTES_KEY = 'hilight-backup-notes';
export const BACKUP_TIMES_KEY = 'hilight-backup-times';

/** Remind me to back up: on unless the reader turned it off. */
export const backupRemind = keptSetting(BACKUP_REMIND_KEY, onOrOff('on'));
/** A backup holds the reader's notes on words and phrases: on unless turned off. */
export const backupNotes = keptSetting(BACKUP_NOTES_KEY, onOrOff('on'));
/** A backup holds the reading log's times (when and how long each sitting was): on unless turned off. */
export const backupTimes = keptSetting(BACKUP_TIMES_KEY, onOrOff('on'));

