/**
 * Sprint 2, story 2.6 (promise inventory, step B4): no changes the reader didn't make, or didn't expect from what the
 * screen said. Each test names the inventory item it keeps.
 */
import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { KNOWN, UNKNOWN, type Level } from '../src/types';

const { joinedLevelsMessage } = await import('../src/app/actions');
const { corrections, correctionList, moveDictionaryForm, setDictionaryForm } = await import('../src/app/corrections');
const { setCorrections } = await import('../src/text/corrections');
const { marksMoveOn } = await import('../src/app/word-mode');
const { moveAllLabel } = await import('../src/app/components/practice/SessionEnd');
const { firstGestureLine } = await import('../src/app/tips');
const { changeTitle, changeDetail } = await import('../src/app/components/copies/RecentChanges');
const { OPENING_STEPS } = await import('../src/app/components/OpeningPage');
const { MeaningsView } = await import('../src/app/components/word-panel/MeaningsView');
const { pickSense } = await import('../src/app/sense-picks');
const { language } = await import('../src/app/state');

const LEARNING = 1 as Level;
const names: Record<number, string> = { [UNKNOWN]: 'Unknown', [LEARNING]: 'Learning', [KNOWN]: 'Known' };
const name = (id: Level) => names[id]!;

beforeEach(() => {
  localStorage.clear();
  corrections.value = {};
  setCorrections('es', null);
  language.value = 'es';
});

afterEach(() => cleanup());

describe('A-012: changing "Change it for" after picking a form moves the pick', () => {
  const here = ['yo', 'mucho'] as const;

  it('from this sentence to every time', () => {
    setDictionaryForm('es', 'como', 'comer', { at: here });
    moveDictionaryForm('es', 'como', 'comer', here, undefined);
    expect(correctionList('es')).toEqual([{ kind: 'form', printed: 'como', form: 'comer' }]);
  });

  it('and back to this sentence only', () => {
    setDictionaryForm('es', 'como', 'comer');
    moveDictionaryForm('es', 'como', 'comer', undefined, here);
    expect(correctionList('es')).toEqual([{ kind: 'form', printed: 'como', form: 'comer', at: ['yo', 'mucho'] }]);
  });
});

describe('F-029: the try-out in Settings moves on as the book does', () => {
  it('Unknown on a word that was Unknown moves on; Unknown on a word with a level keeps it', () => {
    expect(marksMoveOn(UNKNOWN, UNKNOWN, true)).toBe(true);
    expect(marksMoveOn(UNKNOWN, LEARNING, true)).toBe(false);
    expect(marksMoveOn(LEARNING, UNKNOWN, true)).toBe(true);
    expect(marksMoveOn(KNOWN, LEARNING, false)).toBe(false);
  });
});

describe('C-053: Practice end moves every offered word to its offer, and says no more than "up"', () => {
  it('names the count, and the rest once some moved one by one', () => {
    expect(moveAllLabel(3, 3)).toBe('Move all 3 up');
    expect(moveAllLabel(3, 2)).toBe('Move the other 2 up');
    expect(moveAllLabel(3, 1)).toBe('Move the other word up');
    expect(moveAllLabel(3, 0)).toBe('Move all 3 up');
    expect(moveAllLabel(3, 3)).not.toMatch(/a level/);
  });
});

describe('D-004: joining forms at different levels names the level they now have', () => {
  it('one word, the level set last', () => {
    expect(joinedLevelsMessage([{ word: 'ir', level: LEARNING, kept: 'set' }], name)).toBe(
      'Forms of “ir” had different levels. They are now all Learning, the level you set last.',
    );
  });

  it('one word, none set: the higher level', () => {
    expect(joinedLevelsMessage([{ word: 'ir', level: KNOWN, kept: 'further' }], name)).toBe('Forms of “ir” had different levels. They are now all Known, the higher level.');
  });

  it('several words', () => {
    const merged = [
      { word: 'ir', level: KNOWN as Level, kept: 'further' as const },
      { word: 'ser', level: LEARNING, kept: 'set' as const },
    ];
    expect(joinedLevelsMessage(merged, name)).toBe('Forms of 2 words had different levels. Each word now has the level you set last, or else the higher one.');
  });
});

describe('D-048: Recent changes says the levels of joined forms changed', () => {
  const record = (n: number) => ({
    id: 'x',
    at: Date.now(),
    language: 'es',
    cause: n === 1 ? { kind: 'forms' as const, into: 'ir', forms: ['fue', 'iba'], kept: 'set' as const } : { kind: 'forms' as const, kept: 'further' as const },
    words: Array.from({ length: n }, (_, i) => ({ word: `w${i}`, before: LEARNING, after: KNOWN })),
  });

  it('in the title and the detail', () => {
    expect(changeTitle(record(1) as never)).toBe('fue and iba now listed under ir, at one level');
    expect(changeTitle(record(3) as never)).toBe('Forms of 3 words now listed under one word each, at one level');
    expect(changeDetail(record(3) as never)).toContain('each kept the higher level');
    expect(changeDetail(record(1) as never)).toContain('which you set last');
  });
});

describe('A-010: the first-page tip names the level a second click gives', () => {
  it('with the three default levels, Known', () => {
    expect(firstGestureLine('mouse')).toBe('Click a word to mark it Learning. Click again to mark it Known.');
  });
});

describe('A-006: opening a book does not say it is deciding which words you know', () => {
  it('it says it is showing your marks', () => {
    expect(OPENING_STEPS.mark).toBe('Showing your marks');
  });
});

describe('A-002: a definition picked for a word says it reaches every sentence and Practice', () => {
  const senses = [
    { text: 'to eat', partOfSpeech: 'verb' },
    { text: 'to have lunch', partOfSpeech: 'verb' },
  ];

  it('says nothing before a pick (the line keeps its room, unseen), and where the pick reaches after', () => {
    const view = (here = 0) => <MeaningsView word="comer" entry={null} result={{ ok: false, reason: 'not-found' }} senses={senses as never} here={here} />;
    const { rerender } = render(view());
    const line = () => screen.getByText('You picked a definition. HiLight shows it for this word everywhere, and Practice uses it.');
    expect(line().classList.contains('not-yet')).toBe(true);
    expect(line().getAttribute('aria-hidden')).toBe('true');
    pickSense('es', 'comer', 'to have lunch');
    rerender(view(1));
    expect(line().classList.contains('not-yet')).toBe(false);
    expect(line().getAttribute('aria-hidden')).toBeNull();
  });
});
