import { describe, expect, it } from 'vitest';
import { formMeaning, formSaysNoTime } from '../src/forms/form-meaning';
import type { FoundCard } from '../src/forms/paradigm-layout';

const found = (title: string, place = 'yo'): FoundCard => ({ card: { title, cells: [] } as unknown as FoundCard['card'], group: '', place });

describe("what a verb's form adds, for the word panel's row (word panel family round, 17 Dec)", () => {
  it('says the meaning first and the grammar name last, in brackets', () => {
    expect(formMeaning(found('Imperfect'))).toBe('was doing, used to do (imperfect)');
    expect(formMeaning(found('Future'))).toBe('will do (future)');
    expect(formMeaning(found('Subjunctive II', 'ich'))).toBe('would do; were, after an “if” (subjunctive II)');
  });
  it('names a form with a name of its own', () => {
    expect(formMeaning(found('Infinitive, gerund and participle', 'gerund'))).toBe('doing (gerund)');
  });
  it('has nothing to say about the present, or a card it does not know', () => {
    expect(formMeaning(found('Present'))).toBeNull();
    expect(formMeaning(found('With particles', 'subject'))).toBeNull();
  });
});

describe('the row in every language with verb tables (17 Dec)', () => {
  it('reads a tense card the same way in every language', () => {
    expect(formMeaning(found('Simple past', 'je'))).toBe('did (simple past)');
    expect(formMeaning(found('Past', 'ik, jij, hij'))).toBe('did (past)');
    expect(formMeaning(found('Past, feminine', 'ona'))).toBe('did (past)');
    expect(formMeaning(found('Pluperfect', 'eu'))).toBe('had done (pluperfect)');
    expect(formMeaning(found('Future subjunctive', 'eu'))).toBe('does, after a “when” or “if” about the future (future subjunctive)');
  });
  it('leaves the brackets of a card title out, so brackets never sit inside brackets', () => {
    expect(formMeaning(found('Reported past (-miş)', 'o'))).toBe('did, so they say (reported past)');
    expect(formMeaning(found('Habitual (-ir)', 'o'))).toBe('does, as a habit (habitual)');
    expect(formMeaning(found('Present (-iyor)', 'o'))).toBeNull();
  });
  it('does not repeat a name the meaning already says', () => {
    expect(formMeaning(found('Must', 'o'))).toBe('must do');
    expect(formMeaning(found('Past, not', 'o'))).toBe('did not (past)');
  });
  it('says that the Finnish forms of "ei ehdi" and "ei soinut" follow ei, and leaves Russian "who did" as it was', () => {
    expect(formMeaning(found('Imperative', 'sinä'), 'fi')).toBe('plain form: used after en, et or ei (does not), or as an order (do it!)');
    expect(formMeaning(found('Participles', 'active past'), 'fi')).toBe('did: used after en, et or ei (did not) and after olen (have done); also “who did”');
    expect(formMeaning(found('Participles', 'active past'), 'ru')).toBe('who did (past active participle)');
  });
  it('says what a Hindi stem and the form for तुम most often are (बन गया, जाओ)', () => {
    expect(formMeaning(found('Imperative', 'तू'), 'hi')).toBe('plain form: used before a helping verb, as in बन गया (became), or as an order (do it!)');
    expect(formMeaning(found('Subjunctive', 'तुम'), 'hi')).toBe('an order: do it! (imperative)');
    expect(formMeaning(found('Subjunctive', 'वह'), 'hi')).toBe('may do, should do (subjunctive)');
  });
  it('reads a card that lists one form per row by the row', () => {
    expect(formMeaning(found('Active', 'past'))).toBe('did (past)');
    expect(formMeaning(found('Active', 'supine'))).toBe('done (supine)');
    expect(formMeaning(found('Active', 'present'))).toBeNull();
    expect(formMeaning(found('Passive', 'past'))).toBe('was done (past passive)');
    expect(formMeaning(found('Past', 'passive'))).toBe('was done (past passive)'); // Finnish valittiin
    expect(formMeaning(found('Verb', 'past participle (har …)'))).toBe('done (past participle)');
    expect(formMeaning(found('Verb', '-ing form'))).toBe('doing (-ing form)');
    expect(formMeaning(found('Verb', 'he, she, it'))).toBeNull();
    expect(formMeaning(found('Adverbial participles', 'past'))).toBe('having done (adverbial participle)');
    expect(formMeaning(found('Participles', 'active past'))).toBe('who did (past active participle)');
    expect(formMeaning(found('Participles', 'passive past'))).toBe('done (past passive participle)');
  });
  it('says nothing for a noun or an adjective', () => {
    expect(formMeaning(found('Noun', 'plural'))).toBeNull();
    expect(formMeaning(found('Adjective', 'comparative'))).toBeNull();
  });
});

describe('a Finnish place case (Ane, 18 Dec 2026)', () => {
  it('says what the case adds, and "more than one" for a plural', () => {
    expect(formMeaning(found('Cases', 'singular inessive (in)'))).toBe('in (inessive)');
    expect(formMeaning(found('Cases', 'plural illative (into)'))).toBe('into, more than one (illative plural)');
    expect(formMeaning(found('Cases', 'singular allative (onto, to)'))).toBe('onto, to (allative)');
  });
  it('has nothing to say about the plain cases', () => {
    expect(formMeaning(found('Cases', 'singular partitive'))).toBeNull();
    expect(formMeaning(found('Cases', 'plural nominative'))).toBeNull();
  });
});

describe('verbs whose past forms speak of now (hand check of modern Arabic pages, 18 Dec 2026)', () => {
  it('gives Arabic ليس "is not" no "did (past)" row, printed with or without its vowels', () => {
    expect(formSaysNoTime('ar', 'ليس')).toBe(true);
    expect(formSaysNoTime('ar', 'لَيْسَ')).toBe(true);
    expect(formSaysNoTime('ar', 'كان')).toBe(false);
  });
});

