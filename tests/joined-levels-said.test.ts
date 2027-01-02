/**
 * What the reader is told when saved forms of one word come under its dictionary form (code health week, 23 Dec 2026):
 * the message, its Undo, and the row on the What's new card. How the levels join is in forms-levels.test.ts; here it is
 * what actions.ts says about it, written down before that code moves to a file of its own.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/reader/reader', () => ({ createReader: () => ({ book: { value: null, peek: () => null }, close: vi.fn(), setLanguage: vi.fn() }) }));

const { joinedLevelsMessage } = await import('../src/app/actions');
const { language, modal, placedMessage, toasts, updateChanges } = await import('../src/app/state');
const { forms } = await import('../src/phrases/forms');
const { createVocabulary, vocabulary } = await import('../src/vocab/vocabulary');
const { levelForms } = await import('../src/vocab/level-forms');
const { formsLeft } = await import('../src/vocab/forms-left');
const { settleFormTable } = await import('../src/forms/registry');
const { listChanges, undoChange } = await import('../src/vocab/changes');

const name = (id: number) => ['Unknown', 'Learning', 'Known'][id] ?? '';
const undoToast = () => toasts.value.find((t) => t.kind === 'undo');

beforeEach(() => {
  language.value = 'es';
  settleFormTable('es');
  modal.value = null;
  toasts.value = [];
  placedMessage.value = null;
});

/** Two forms of a word saved at two levels, `form` the later, and then a lookup finds them to be one word. */
async function joinTwo(form: string, word: string): Promise<void> {
  await vocabulary.load('es');
  await vocabulary.set('es', [{ word, level: 2 }]);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await vocabulary.set('es', [{ word: form, level: 1 }]);
  toasts.value = [];
  forms.learn('es', form, word);
}

describe('forms of one word saved at different levels', () => {
  it('are said to have the level set last, with Undo, and are listed in Recent changes', async () => {
    await joinTwo('casas', 'casa');
    await vi.waitFor(() => expect(undoToast()?.message).toBe('Forms of “casa” had different levels. They are now all Learning, the level you set last.'));
    expect(vocabulary.level('es', 'casa')).toBe(1);
    await vi.waitFor(async () => expect((await listChanges()).map((c) => c.cause)).toContainEqual(expect.objectContaining({ kind: 'forms', into: 'casa', kept: 'set' })));
    await undoToast()!.undo!();
    expect(['casa', 'casas'].map((word) => vocabulary.level('es', word))).toEqual([2, 1]);
    // They stay apart when HiLight is opened again.
    const reopened = createVocabulary({ forms: levelForms, left: formsLeft });
    await reopened.load('es');
    expect(['casa', 'casas'].map((word) => reopened.level('es', word))).toEqual([2, 1]);
    // Undone, the change is not offered for undoing again.
    expect((await listChanges()).filter((c) => c.cause.kind === 'forms')).toEqual([]);
  });

  it('get their own levels back from Recent changes too, but not one the reader has changed since', async () => {
    await joinTwo('mesas', 'mesa');
    await joinTwo('sillas', 'silla');
    const join = async (into: string) => (await listChanges()).find((c) => c.cause.kind === 'forms' && c.cause.into === into)!;
    await vi.waitFor(async () => expect(await join('silla')).toBeDefined());
    await vocabulary.set('es', [{ word: 'silla', level: 3 }]);
    await undoChange(await join('mesa'), vocabulary);
    await undoChange(await join('silla'), vocabulary);
    expect(['mesa', 'mesas', 'silla', 'sillas'].map((word) => vocabulary.level('es', word))).toEqual([2, 1, 3, 3]);
    // A level given to either is again the level of both.
    await vocabulary.set('es', [{ word: 'mesas', level: 3 }]);
    expect(vocabulary.level('es', 'mesa')).toBe(3);
  });

  it('in Practice are said on the word’s own card, not over the round', async () => {
    modal.value = 'practice';
    await joinTwo('perros', 'perro');
    await vi.waitFor(() => expect(placedMessage.value).toMatchObject({ place: 'practice-card', key: 'perro' }));
    expect(undoToast()).toBeUndefined();
  });

  it('found when an update’s table of forms comes into use, are told on the What’s new card', async () => {
    language.value = 'it';
    forms.learn('it', 'case', 'casa');
    forms.learn('it', 'libri', 'libro');
    await vocabulary.load('it');
    await vocabulary.importRows([
      { language: 'it', word: 'casa', level: 2, changed: 1000 },
      { language: 'it', word: 'case', level: 1, changed: 3000 },
      { language: 'it', word: 'libri', level: 1, changed: 1000 },
    ]);
    toasts.value = [];
    settleFormTable('it');
    const told = (key: string) => updateChanges.value.find((c) => c.key === key);
    await vi.waitFor(() => expect(told('it-forms-levels')?.message).toContain('Forms of “casa” had different levels.'));
    expect(told('it-listed-under')).toMatchObject({ message: '2 saved Italian words are now listed under their dictionary forms, such as case under casa.', action: { label: 'Show the words' } });
    expect(undoToast()).toBeUndefined();
  });

  it('are told by how the level was chosen, for one word and for several', () => {
    const merge = (word: string, kept: 'set' | 'further') => ({ word, level: 2 as const, kept });
    expect(joinedLevelsMessage([merge('casa', 'further')], name)).toBe('Forms of “casa” had different levels. They are now all Known, the higher level.');
    expect(joinedLevelsMessage([merge('a', 'set'), merge('b', 'set')], name)).toContain('Forms of 2 words had different levels. Each word now has the level you set last.');
    expect(joinedLevelsMessage([merge('a', 'set'), merge('b', 'further')], name)).toContain('the level you set last, or else the higher one.');
    expect(joinedLevelsMessage([merge('a', 'further'), merge('b', 'further')], name)).toContain('the higher of its levels.');
  });
});
