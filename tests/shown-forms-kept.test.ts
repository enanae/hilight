// The spelling a saved word is shown in (src/vocab/shown-forms.ts): what is kept, what is not, and what an undo does.
import { beforeEach, describe, expect, it } from 'vitest';
import { forgetShownForms, rememberNounCapital, rememberShownForm, restoreShownForm, SHOWN_FORMS_KEY, shownForm, storedShownForm } from '../src/vocab/shown-forms';

beforeEach(() => {
  localStorage.clear();
  forgetShownForms();
});

describe('the spelling a saved word is shown in', () => {
  it('is its key when what is stored cannot be read, and is kept anew from there', () => {
    localStorage.setItem(SHOWN_FORMS_KEY, '{{');
    expect(shownForm('ar', 'كتب')).toBe('كتب');
    rememberShownForm('ar', 'كتب', 'كَتَبَ');
    expect(shownForm('ar', 'كتب')).toBe('كَتَبَ');
  });

  it('stays the first one met', () => {
    rememberShownForm('ar', 'كتب', 'كَتَبَ');
    rememberShownForm('ar', 'كتب', 'كُتُب');
    expect(shownForm('ar', 'كتب')).toBe('كَتَبَ');
  });

  it("is a German noun's capital, and the first one met stays", () => {
    rememberNounCapital('de', 'löwe', 'Löwe');
    rememberNounCapital('de', 'löwe', 'LÖWE');
    expect(storedShownForm('de', 'löwe')).toBe('Löwe');
  });

  it('keeps no capital from a language that writes nouns without one, from a word in small letters, or from another word', () => {
    rememberNounCapital('es', 'casa', 'Casa');
    rememberNounCapital('de', 'gehen', 'gehen');
    rememberNounCapital('de', 'löwe', 'Hund');
    expect([storedShownForm('es', 'casa'), storedShownForm('de', 'gehen'), storedShownForm('de', 'löwe')]).toEqual([undefined, undefined, undefined]);
  });

  it('goes back to what it was with an undo: another spelling, or none', () => {
    rememberNounCapital('de', 'löwe', 'Löwe');
    restoreShownForm('de', 'löwe', undefined);
    expect(shownForm('de', 'löwe')).toBe('löwe');
    restoreShownForm('de', 'löwe', 'Löwe');
    expect(shownForm('de', 'löwe')).toBe('Löwe');
  });
});
