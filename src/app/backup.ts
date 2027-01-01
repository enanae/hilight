/**
 * A backup file: the saved words of every language and the reader's own
 * choices kept in localStorage, so that another browser or phone can pick up
 * where this one is. Device state (caches, the stored book, timings) is left
 * out. An older export file, a JSON array of word rows, also restores.
 */
export { type Backup, type BackupOptions, type RestoreSummary, type CopyAnswer, BackupError, NOT_A_BACKUP, DAMAGED_BACKUP, NEWER_BACKUP, NOTHING_TO_RESTORE } from './backup-format';
export { BACKED_UP_SETTINGS, BACKED_UP_KEYS } from './backed-up-settings';
export { wordsHere } from './backup-words';
export { restoreMessage, describeRestore, backupFileName, describeBackup, fileSize } from './describe-backup';
export { BACKUP_FAILED, SECOND_PRESS_MS, makeBackup, downloadBackup, saveCopy } from './make-backup';
export { settingsThatChange, type LanguagePreview, type CopyPreview, type AskToOpen, previewCopy } from './preview-backup';
export { finishBackup, restoreBackup, restoreBackupFile } from './restore-backup';
