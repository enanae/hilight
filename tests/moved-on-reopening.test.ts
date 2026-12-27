// Levels that HiLight moved to another word by itself when it was opened again are given back, once, with Undo
// (Ane, 22 Dec 2026). "døra", the door, is a form of dør, and the spelling dør alone is usually "dies", a form of dø.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { givenBackMessage } from '../src/app/moved-on-reopening';
import type { Sitting } from '../src/diary/sittings';
import { parseFormTable } from '../src/forms/table';
import { withUsualFirst } from '../src/forms/usual';
import { closeDatabases } from '../src/vocab/db';
import { BEFORE_FORMS_KEY } from '../src/vocab/before-forms';

const DOORS = withUsualFirst(parseFormTable(['#hilight-forms 1 lemma-edits', 'dø 2r|0 2de', 'dør 3|1 3a 3er'].join('\n') + '\n'), new Map([['dør', 'dø']]));
const HOUR = 3_600_000;
const MARKED_AT = Date.now() - 48 * HOUR;

const sitting = (words: Sitting['words']): Sitting => ({ id: 's', language: 'nb', book: 'b', title: 'Bok', start: MARKED_AT - HOUR, end: MARKED_AT + HOUR, startSection: 0, endSection: 0, words });

/** HiLight opened anew, by a reader who marked døra Learning, and whose level went from dør to dø the last time it was opened. */
async function openedAgain({ changed = MARKED_AT, words = [] as Sitting['words'], met = ['døra'] } = {}) {
  vi.resetModules();
  const [{ putWords }, { recordChange }, { recordEncounter }, diary, { setFormTable }, state, { vocabulary }, { giveBackLevelsMovedOnReopening }] = await Promise.all([
    import('../src/vocab/db'),
    import('../src/vocab/changes'),
    import('../src/app/encounters'),
    import('../src/diary/sittings'),
    import('../src/forms/registry'),
    import('../src/app/state'),
    import('../src/vocab/vocabulary'),
    import('../src/app/moved-on-reopening'),
  ]);
  await putWords([{ language: 'nb', word: 'dø', level: 1, changed }]);
  await recordChange('nb', { kind: 'joined', example: { from: 'dør', to: 'dø' } }, [{ word: 'dør', level: 1 }], () => 0);
  for (const word of met) recordEncounter('nb', word, { sentence: 'Døra er åpen.', book: 'Bok', at: MARKED_AT });
  vi.spyOn(diary, 'readSittings').mockReturnValue([sitting(words)]);
  const said = vi.spyOn(state, 'showUndo');
  setFormTable('nb', DOORS);
  await vocabulary.load('nb');
  return { vocabulary, said, giveBack: () => giveBackLevelsMovedOnReopening('nb'), levels: () => Object.fromEntries(vocabulary.saved('nb').map(({ word, level }) => [word, level])) };
}

describe('levels moved on reopening', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
    // The words kept before levels first followed dictionary forms: none, long ago.
    localStorage.setItem(`${BEFORE_FORMS_KEY}:nb`, JSON.stringify({ words: [] }));
  });

  it('go back to the word marked, once, with Undo', async () => {
    const { vocabulary, said, giveBack, levels } = await openedAgain();
    expect(vocabulary.level('nb', 'døra')).toBe(0);
    expect(await giveBack()).toBe(1);
    expect(levels()).toEqual({ dør: 1 });
    expect(vocabulary.level('nb', 'døra')).toBe(1);
    expect(vocabulary.changedAt('nb', 'dør')).toBe(MARKED_AT);

    const [message, undo] = said.mock.calls[0]!;
    expect(message).toBe('An earlier version of HiLight moved the level you gave “dør” to “dø” by mistake. HiLight has put it back.');
    await undo();
    expect(levels()).toEqual({ dø: 1 });
    expect(await giveBack()).toBe(0);
  });

  it('leave the other word its level where the diary names a mark on it', async () => {
    const { giveBack, levels } = await openedAgain({ words: [{ word: 'dø', from: 0, to: 1 }] });
    expect(await giveBack()).toBe(1);
    expect(levels()).toEqual({ dør: 1, dø: 1 });
  });

  it('leave the other word its level where the reader has met a form of it', async () => {
    const { giveBack, levels } = await openedAgain({ met: ['døra', 'døde'] });
    expect(await giveBack()).toBe(1);
    expect(levels()).toEqual({ dør: 1, dø: 1 });
  });

  it('stay where the reader has given the other word a level since', async () => {
    const { giveBack, levels } = await openedAgain({ changed: Date.now() + HOUR });
    expect(await giveBack()).toBe(0);
    expect(levels()).toEqual({ dø: 1 });
  });

  it('stay where the reader has met no form of the word that lost its level', async () => {
    const { giveBack, levels } = await openedAgain({ met: ['døde'] });
    expect(await giveBack()).toBe(0);
    expect(levels()).toEqual({ dø: 1 });
  });
});

describe('the message', () => {
  it('names up to six words', () => {
    const moves = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((word) => ({ word, wentTo: 'x' }));
    expect(givenBackMessage(moves)).toBe('An earlier version of HiLight moved the levels you gave 8 words to other words by mistake: “a”, “b”, “c”, “d”, “e”, “f” and 2 more. HiLight has put them back.');
  });
});
