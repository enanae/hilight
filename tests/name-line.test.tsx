/**
 * A name on the low line (17 Dec 2026, panel kinds on main): "el Tomás" (Thomas, the apostle) and "la Ximena" (a
 * female given name from Old Spanish [in turn from Basque], variant of Jimena). A name takes no article in any language
 * that gives nouns one, also with head facts kept on the device before the fix, and Wiktionary's note in brackets on
 * where a name came from is not shown, also in a definition kept from before.
 */
import { cleanup, render } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useHeadFacts, type ShownHeadFacts } from '../src/app/components/word-panel/use-head-facts';
import { isProperNoun } from '../src/dictionary/head-facts';
import { parseParadigms } from '../src/forms/paradigms';
import { nounFactsFromTable } from '../src/forms/noun-facts';
import { readableDefinition, readableEntry, sameDefinition, withoutNotes } from '../src/dictionary/wiktionary';
import type { DictionaryEntry } from '../src/types';

afterEach(cleanup);
beforeEach(() => localStorage.clear());

/** The head facts the line shows, with `kept` as the facts the device kept from the word's page. */
function shown(language: string, page: string, partOfSpeech: string | null, kept: unknown[], name = false): ShownHeadFacts {
  localStorage.setItem('hilight-head-facts-3', JSON.stringify({ [`${language}\n${page}`]: kept }));
  let facts: ShownHeadFacts | null = null;
  function Probe() {
    facts = useHeadFacts(language, page, partOfSpeech, null, name);
    return null;
  }
  render(<Probe />);
  return facts!;
}

const headword = (partOfSpeech: string, genders: string[], plural: string | null = null) => ({ partOfSpeech, genders, pluralNoun: false, plural, hanja: null });

describe('a name has no article on the low line', () => {
  // One name per language that sets an article before a noun, with the gender Wiktionary gives it.
  const names: [string, string, string][] = [
    ['es', 'Tomás', 'm'],
    ['es', 'Ximena', 'f'],
    ['pt', 'Tomé', 'm'],
    ['fr', 'Thomas', 'm'],
    ['fr', 'Élodie', 'f'],
    ['it', 'Tommaso', 'm'],
    ['it', 'Anna', 'f'],
    ['de', 'Thomas', 'm'],
    ['nl', 'Thomas', 'm'],
    ['sv', 'Tomas', 'c'],
    ['da', 'Thomas', 'c'],
    ['nb', 'Thomas', 'm'],
  ];
  for (const [language, word, gender] of names) {
    it(`${language} ${word}, with the class the panel shows`, () => {
      const facts = shown(language, word, 'Proper noun', [headword('Proper noun', [gender], language === 'de' ? 'Thomasse' : null)]);
      expect(facts.article).toBeNull();
      expect(facts.plural).toBeNull();
    });
    it(`${language} ${word}, before the panel knows its class (kept facts of the page's first line)`, () => {
      expect(shown(language, word, null, [headword('Proper noun', [gender])]).article).toBeNull();
    });
  }

  it('a common noun keeps its article', () => {
    expect(shown('es', 'casa', 'Noun', [headword('Noun', ['f'])]).article).toBe('la');
    expect(shown('de', 'Haus', 'Noun', [headword('Noun', ['n'], 'Häuser')])).toMatchObject({ article: 'das', plural: 'Häuser' });
  });

  it('a word the panel shows as a name has none, whatever class its page gives', () => {
    // Rosa read as a name, whose page in lower case is the flower (la rosa).
    expect(shown('es', 'rosa', 'Noun', [headword('Noun', ['f'])], true).article).toBeNull();
  });

  it('Polish keeps a name\'s gender after it, which is no article', () => {
    expect(shown('pl', 'Tomasz', 'Proper noun', [headword('Proper noun', ['m'])]).after).toBe('masculine');
  });
});

describe('the form tables give a name no article', () => {
  const es = parseParadigms(['@noun sg pl f.sg f.pl', 'rosa\tnoun\t= 4s - -\tf'].join('\n'));
  it('Rosa as a name is not "la Rosa", though rosa is a noun of the tables', () => {
    expect(nounFactsFromTable('es', es, 'Rosa', 'Proper noun')).toBeUndefined();
    expect(nounFactsFromTable('es', es, 'Rosa', 'Noun')).toEqual({ article: 'la', plural: null, after: null });
  });
  it('knows a name\'s class by either name', () => {
    expect(isProperNoun('Proper noun')).toBe(true);
    expect(isProperNoun('proper noun')).toBe(true);
    expect(isProperNoun('Noun')).toBe(false);
    expect(isProperNoun(null)).toBe(false);
  });
});

describe('a note in brackets on where a name came from', () => {
  const XIMENA = 'a female given name from Old Spanish [in turn from Basque], variant of Jimena';

  it('is left out of the definition', () => {
    expect(readableDefinition(XIMENA)).toBe('a female given name from Old Spanish, variant of Jimena');
    expect(withoutNotes('a male given name [from Hebrew]')).toBe('a male given name');
    expect(withoutNotes('a surname [of Basque origin].')).toBe('a surname.');
    expect(withoutNotes('a male given name from Arabic [ultimately from Aramaic], equivalent to English Thomas')).toBe('a male given name from Arabic, equivalent to English Thomas');
  });

  it('leaves out when a word had the meaning, and the numbers of footnotes', () => {
    expect(readableDefinition('to set on fire [from 720]')).toBe('to set on fire');
    expect(readableDefinition('a work of art [since c. 2008]; a job [14th–19th c.]')).toBe('a work of art; a job');
    expect(readableDefinition('a verb [note 1]')).toBe('a verb');
    expect(readableDefinition('a bottle [2.5 liters]')).toBe('a bottle [2.5 liters]');
  });

  it('leaves out how the word is built into a sentence', () => {
    expect(readableDefinition('to hear [auxiliary avere]')).toBe('to hear');
    expect(readableDefinition('to result from [+عَنْ (object)], to happen to [+لِ (object)]')).toBe('to result from, to happen to');
    expect(readableDefinition('to hope [(often) with of]; to long')).toBe('to hope; to long');
    expect(readableDefinition('to make love [reciprocal or with kanssa ‘with’]')).toBe('to make love');
    // A note may hold brackets of its own (Italian abbellare).
    expect(readableDefinition('to be pleasing [with a ‘to [someone]’] (like)')).toBe('to be pleasing (like)');
    // Written straight into the line, its words left once its tags were taken (Finnish pyytää, 18 Dec 2026).
    expect(readableDefinition('to ask (for), request [with or ‘who is asked’, along with ‘for something’]')).toBe('to ask (for), request');
    expect(readableDefinition('[with accusative] to wait for')).toBe('to wait for');
  });

  it('leaves out a long explanation of English words that already say the same', () => {
    expect(readableDefinition('list, register, roll (register or roll of paper consisting of an enumeration or compilation of a set of possible items)')).toBe('list, register, roll');
    expect(readableDefinition('to serve; to call, to name (to consider (someone) as a true representative of a category); to use')).toBe('to serve; to call, to name; to use');
    for (const kept of [
      // One word alone: which of its meanings.
      'party (a political group considered as a formal whole)',
      'bank, shore (border between land and water)',
      'Frankfurt, Frankfurt am Main (the largest city in Hesse, in central Germany)',
      'to go, to walk (used of regular movement on foot, there and back)',
      'must, have to (minun pitää: I must; sinun pitää: you must, you have to)',
      'to send, to dispatch (of a person who sends a letter to somebody)',
    ]) expect(readableDefinition(kept)).toBe(kept);
  });

  it('puts the explanation of an English word in brackets, as on the Thai and Indonesian pages', () => {
    expect(readableDefinition('screen: surface on which pictures may be displayed.')).toBe('screen (surface on which pictures may be displayed)');
    expect(readableDefinition('to avoid: to keep away (from); to stay away (from)')).toBe('to avoid (to keep away (from); to stay away (from))');
    expect(readableDefinition('force, coercion: the use of bodily power to make somebody do something')).toBe('force, coercion');
    for (const kept of [
      'hollow container: bowl, vessel, etc.',
      'judicial officer: judge, justice, etc.',
      'to take by force: to usurp, to seize, to rob, etc.',
      'gold coin: dinar',
      'female equivalent of raposo: vixen (female fox)',
      'flamme opp: to flare up, leap into flame',
    ]) expect(readableDefinition(kept)).toBe(kept);
  });

  it('leaves out what a small word is for, before the words that say what it means', () => {
    expect(readableDefinition('denotes location; above, over')).toBe('above, over');
    expect(readableDefinition('introduces a clause of doubt: as if, that supposedly')).toBe('as if, that supposedly');
    expect(readableDefinition('used to express pleasure, surprise, or happiness')).toBe('used to express pleasure, surprise, or happiness');
    expect(readableDefinition('denotes static location; also an internal state')).toBe('denotes static location; also an internal state');
  });

  it('keeps the explanations that alone tell two definitions apart', () => {
    const texts = [
      'to commemorate, to mark (to honor the memory of someone with a ceremony)',
      'to commemorate, to mark (to serve as a memorial to someone or something)',
      'to record, to write down (to put something on paper so that it is kept)',
    ];
    const entry = readableEntry({ word: 'upamiętniać', phonetic: '', definitions: texts.map((text) => ({ text, partOfSpeech: 'Verb' })) } as DictionaryEntry);
    expect(entry.definitions.map(({ text }) => text)).toEqual([texts[0], texts[1], 'to record, to write down']);
  });

  it('leaves other brackets alone', () => {
    expect(withoutNotes('to take [something] from [someone]')).toBe('to take [something] from [someone]');
    expect(withoutNotes('a king [of the Franks]')).toBe('a king [of the Franks]');
  });

  it('is left out of a definition kept from before, and a meaning picked then is still found', () => {
    const entry = readableEntry({ word: 'Ximena', phonetic: '', definitions: [{ text: XIMENA, partOfSpeech: 'Proper noun' }] } as DictionaryEntry);
    expect(entry.definitions[0]!.text).toBe('a female given name from Old Spanish, variant of Jimena');
    expect(sameDefinition(entry.definitions[0]!.text, XIMENA)).toBe(true);
  });
});
