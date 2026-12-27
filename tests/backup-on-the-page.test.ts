/**
 * A restored setting changes the open page too. A file of its own: here each setting starts as on a device where the
 * reader has chosen nothing.
 */
import { describe, expect, it } from 'vitest';
import { restoreBackup } from '../src/app/backup';
import { backupNotes, backupRemind, backupTimes } from '../src/app/backup-settings';
import { bottomBarKnown, bottomBarShows } from '../src/app/bottom-bar';
import { formTablesOff } from '../src/app/form-tables';
import { gestureScheme } from '../src/app/gesture-scheme';
import { levelNamesShown } from '../src/app/level-names';
import { clickChangesLevel } from '../src/app/level-ring';
import { chosenStrongerMarks } from '../src/app/mark-strength';
import { readPastKnown } from '../src/app/read-past';
import { sortSize } from '../src/app/sort';
import * as state from '../src/app/state';
import { topStrip } from '../src/app/top-strip';
import { moveAfterMark, stopAtKnown } from '../src/app/word-mode';
import { definitionShown, readingHand } from '../src/app/word-sheet';
import { fetchAheadSetting } from '../src/dictionary/settings';
import { DEFAULT_LEVELS, MARK_UNKNOWN_KEY } from '../src/levels/config';
import { newADay, pauseAbove } from '../src/practice/new-words';
import { chosenStartSteps, practiceMovesLevels, practicePhrases, sessionSize } from '../src/practice/settings';
import { listenVoiceChoice, readsAloud, soundsOn, vibrationOn } from '../src/sound/settings';
import { CHOSEN, fileWith } from './chosen-settings';

/** What the open page goes by, for each setting that changes there without opening HiLight again. */
const onThePage = () => ({
  fontSize: state.fontSize.value,
  lineSpacing: state.lineSpacing.value,
  justify: state.justify.value,
  levels: state.levels.value,
  theme: state.theme.value,
  fetchAhead: fetchAheadSetting.value,
  wordModeAllWords: stopAtKnown.value,
  wordModeMoveOn: moveAfterMark.value,
  wordSheetDefinition: definitionShown.value,
  readingHand: readingHand.value,
  levelNames: levelNamesShown(),
  practiceStartSteps: chosenStartSteps.value,
  practicePhrases: practicePhrases.value,
  practiceMovesLevels: practiceMovesLevels.value,
  newWordsADay: newADay.value,
  newWordsPauseAbove: pauseAbove.value,
  showLastLookup: state.showLastSeen.value,
  wordParts: state.showsWordParts.value,
  showHanja: state.showsHanja.value,
  bottomBar: bottomBarShows.value,
  bottomBarKnown: bottomBarKnown.value,
  topStrip: topStrip.value,
  coverLearning: state.coverLearning.value,
  strongerMarks: chosenStrongerMarks.value,
  tapChangesLevel: clickChangesLevel.value,
  wordForms: formTablesOff.value,
  sounds: soundsOn.value,
  vibration: vibrationOn.value,
  readAloud: readsAloud.value,
  listenVoice: listenVoiceChoice.value,
  chineseVariant: state.chineseVariant.value,
  chineseReadings: state.chineseReadingStyle.value,
  defaultBookLanguage: state.defaultBookLanguage.value,
  touchGestures: gestureScheme.value,
  practiceSize: sessionSize.value,
  sortSize: sortSize.value,
  readPastKnown: readPastKnown.value,
  backupReminder: backupRemind.value,
  backupNotes: backupNotes.value,
  backupTimes: backupTimes.value,
});

describe('a restored setting', () => {
  it('is what the open page goes by at once, without opening HiLight again', async () => {
    await restoreBackup(fileWith(CHOSEN));
    expect(onThePage()).toMatchInlineSnapshot(`
      {
        "backupNotes": false,
        "backupReminder": false,
        "backupTimes": true,
        "bottomBar": "chapter-of",
        "bottomBarKnown": "show",
        "chineseReadings": "both",
        "chineseVariant": "cn",
        "coverLearning": true,
        "defaultBookLanguage": "fr",
        "fetchAhead": "off",
        "fontSize": 24,
        "justify": "on",
        "levelNames": true,
        "levels": [
          {
            "color": "violet",
            "id": 0,
            "name": "Unknown",
            "style": "none",
          },
          {
            "color": "amber",
            "id": 1,
            "name": "New to me",
            "style": "highlight",
          },
          {
            "color": "green",
            "id": 2,
            "name": "Known",
            "style": "none",
          },
        ],
        "lineSpacing": "loose",
        "listenVoice": "hilight",
        "newWordsADay": 0,
        "newWordsPauseAbove": "never",
        "practiceMovesLevels": false,
        "practicePhrases": "off",
        "practiceSize": 20,
        "practiceStartSteps": {
          "1": "off",
        },
        "readAloud": true,
        "readPastKnown": true,
        "readingHand": "left",
        "showHanja": true,
        "showLastLookup": false,
        "sortSize": 12,
        "sounds": true,
        "strongerMarks": true,
        "tapChangesLevel": true,
        "theme": "sepia",
        "topStrip": "hide",
        "touchGestures": "ring",
        "vibration": false,
        "wordForms": {
          "es": true,
        },
        "wordModeAllWords": true,
        "wordModeMoveOn": false,
        "wordParts": false,
        "wordSheetDefinition": "tap",
      }
    `);
  });

  it('shows the levels as the file has them, on a device where unknown words had no mark', async () => {
    localStorage.setItem(MARK_UNKNOWN_KEY, 'off');
    await restoreBackup(fileWith({ levels: DEFAULT_LEVELS }));
    expect(state.markUnknown.value).toBe(true);
  });
});
