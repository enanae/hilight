/**
 * Launch checklist 1.7: every name HiLight keeps something under is either held by a backup or listed, with a reason,
 * as left out on purpose (left-out-of-backup.ts). A new setting that is in neither fails here. The settings added on
 * 14 Dec 2026 also survive a round trip and merge with what the device holds.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { BACKED_UP_KEYS, makeBackup, restoreBackup } from '../src/app/backup';
import { isLeftOutOfBackup, LEFT_OUT_OF_BACKUP } from '../src/app/left-out-of-backup';
import { forgetPick, pickedSense, pickSense } from '../src/app/sense-picks';
import { formsLeft, leaveForms } from '../src/vocab/forms-left';
import { sortedIn } from '../src/app/sort';
import { listenVoiceChoice, readsAloud, soundsOn } from '../src/sound/settings';
import { chineseVariant, defaultBookLanguage } from '../src/app/state';
import { gestureScheme } from '../src/app/gesture-scheme';
import { sessionSize } from '../src/practice/settings';
import { readPastKnown } from '../src/app/read-past';
import { backupRemind } from '../src/app/backup-settings';

const sources = import.meta.glob<string>('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

/** Every "hilight-…" name written in the code, in quotes or at the start of a template. */
function namesInTheCode(): Map<string, string> {
  const names = new Map<string, string>();
  for (const [file, text] of Object.entries(sources)) {
    for (const match of text.matchAll(/['"`](hilight-[a-z0-9-]+)(?:['"]|\$\{)/gu)) names.set(match[1]!, file);
  }
  return names;
}

const file = (settings: Record<string, unknown>) => ({ app: 'hilight', backup: 1, created: '', words: [], phrases: [], settings });

beforeEach(() => {
  localStorage.clear();
});

describe('every stored name is in a backup or left out on purpose', () => {
  it('finds the names in the code (the scan itself works)', () => {
    const names = namesInTheCode();
    expect(names.has('hilight-sense-picks')).toBe(true);
    expect(names.has('hilight-column-width-')).toBe(true);
  });

  it('has no name that is in neither list', () => {
    const neither = [...namesInTheCode()].filter(([name]) => !BACKED_UP_KEYS.includes(name) && !isLeftOutOfBackup(name)).map(([name, where]) => `${name} (${where})`);
    expect(neither).toEqual([]);
  });

  it('lists nothing as left out that a backup holds, and gives every left-out name a reason', () => {
    expect(BACKED_UP_KEYS.filter((key) => key in LEFT_OUT_OF_BACKUP)).toEqual([]);
    expect(Object.entries(LEFT_OUT_OF_BACKUP).filter(([, reason]) => reason.trim().length < 10)).toEqual([]);
  });

  it('lists no name the code no longer uses', () => {
    const names = namesInTheCode();
    expect(Object.keys(LEFT_OUT_OF_BACKUP).filter((name) => !names.has(name))).toEqual([]);
  });
});

describe('the settings added to backups on 14 Dec 2026', () => {
  it('round trip: definitions picked, book titles, forms left, words sorted by hand and the plain choices', async () => {
    pickSense('es', 'banco', 'bench');
    localStorage.setItem('hilight-book-titles', JSON.stringify({ 'raton|coloma': 'El ratón Pérez' }));
    leaveForms('es', ['casas']);
    localStorage.setItem('hilight-sorted', JSON.stringify({ es: ['gato'] }));
    for (const [key, value] of [
      ['hilight-sounds', 'on'],
      ['hilight-vibration', 'off'],
      ['hilight-read-aloud', 'on'],
      ['hilight-listen-voice', 'hilight'],
      ['hilight-chinese-variant', 'cn'],
      ['hilight-chinese-reading', 'both'],
      ['hilight-default-lang', 'fr'],
      ['hilight-touch-gestures', 'ring'],
      ['hilight-practice-size', '20'],
      ['hilight-sort-size', '12'],
      ['hilight-read-past-known', 'on'],
      ['hilight-backup-remind', 'off'],
    ]) localStorage.setItem(key!, value!);
    const made = JSON.parse(JSON.stringify(await makeBackup()));
    expect(made.settings).toMatchObject({
      sensePicks: { 'es\u0000banco': 'bench' },
      bookTitles: { 'raton|coloma': 'El ratón Pérez' },
      formsLeft: { es: ['casas'] },
      sortedByHand: { es: ['gato'] },
      sounds: 'on',
      vibration: 'off',
      readAloud: 'on',
      listenVoice: 'hilight',
      chineseVariant: 'cn',
      chineseReadings: 'both',
      defaultBookLanguage: 'fr',
      touchGestures: 'ring',
      practiceSize: '20',
      sortSize: '12',
      readPastKnown: 'on',
      backupReminder: 'off',
    });

    localStorage.clear();
    forgetPick('es', 'banco');
    await restoreBackup(made);
    expect(pickedSense('es', 'banco')).toBe('bench');
    expect([...formsLeft('es')]).toEqual(['casas']);
    expect([...sortedIn('es')]).toEqual(['gato']);
    expect(soundsOn.value).toBe(true);
    expect(readsAloud.value).toBe(true);
    expect(listenVoiceChoice.value).toBe('hilight');
    expect(chineseVariant.value).toBe('cn');
    expect(defaultBookLanguage.value).toBe('fr');
    expect(gestureScheme.value).toBe('ring');
    expect(sessionSize.value).toBe(20);
    expect(readPastKnown.value).toBe(true);
    expect(backupRemind.value).toBe(false);
  });

  it('merges picks, titles, forms left and sorted words with the device’s own', async () => {
    pickSense('es', 'banco', 'bank');
    pickSense('es', 'gato', 'cat');
    localStorage.setItem('hilight-book-titles', JSON.stringify({ a: 'Mine', b: 'Kept' }));
    leaveForms('es', ['perros']);
    localStorage.setItem('hilight-sorted', JSON.stringify({ es: ['casa'] }));
    await restoreBackup(file({ sensePicks: { 'es\u0000banco': 'bench' }, bookTitles: { a: 'Theirs' }, formsLeft: { es: ['casas'] }, sortedByHand: { es: ['gato'] } }));
    expect(pickedSense('es', 'banco')).toBe('bench');
    expect(pickedSense('es', 'gato')).toBe('cat');
    expect(JSON.parse(localStorage.getItem('hilight-book-titles')!)).toEqual({ a: 'Theirs', b: 'Kept' });
    expect([...formsLeft('es')].sort()).toEqual(['casas', 'perros']);
    expect([...sortedIn('es')].sort()).toEqual(['casa', 'gato']);
  });

  it('drops what is malformed', async () => {
    await restoreBackup(file({ sensePicks: { nokey: 'x' }, practiceSize: '7', touchGestures: 'swipe', chineseVariant: 'hk', formsLeft: { es: [3] } }));
    expect(localStorage.getItem('hilight-sense-picks')).toBeNull();
    expect(localStorage.getItem('hilight-practice-size')).not.toBe('7');
    expect(localStorage.getItem('hilight-touch-gestures')).toBeNull();
    expect(localStorage.getItem('hilight-chinese-variant')).not.toBe('hk');
    expect([...formsLeft('es')]).toEqual([]);
  });
});
