import { describe, expect, it } from 'vitest';
import { classInSentence } from '../src/app/class-in-sentence';
import { useGrammarSenses } from '../src/dictionary/grammar-senses';
import { entryFrom } from '../src/dictionary/wiktionary';

describe('English check of 17 Dec 2026 (held-out novel)', () => {
  it('reads "like" by its two own senses, not as the verb it is counted as most often', () => {
    useGrammarSenses('en', 'like\tPreposition\tsimilar to\nlike\tVerb\tenjoy\n');
    expect(classInSentence('a sound ', 'en', 'like')).toBeUndefined();
  });

  it('puts a line that only says how the word is used after its meanings', () => {
    const draw = entryFrom([{ partOfSpeech: 'Verb', definitions: ['Senses relating to exerting force or pulling.', 'To drag, pull.'] }], 'draw', () => false, 'en');
    expect(draw?.definitions[0]?.text).toBe('To drag, pull.');
    const least = entryFrom([{ partOfSpeech: 'Adjective', definitions: ['Chiefly preceded by the', 'Smallest in size.'] }], 'least', () => false, 'en');
    expect(least?.definitions[0]?.text).toBe('Smallest in size.');
  });

  it('keeps a function word\'s "Used to …" meaning first', () => {
    const be = entryFrom([{ partOfSpeech: 'Verb', definitions: ['Used to form the passive voice.', 'To exist.'] }], 'be', () => false, 'en');
    expect(be?.definitions[0]?.text).toBe('Used to form the passive voice.');
  });
});

describe('a spelling-alphabet word (William, 17 Dec 2026)', () => {
  it('counts as a letter\'s name, so the given name comes first', async () => {
    const { isLetterName } = await import('../src/dictionary/letter-names');
    expect(isLetterName('radiotelephony clear-code word for the letter W.')).toBe(true);
    expect(isLetterName('A male given name from the Germanic languages.')).toBe(false);
  });
});

describe('reading an English page (17 Dec 2026)', () => {
  const page = (html: string) => ({ parse: { text: { '*': `<div class="mw-parser-output"><h4>Verb</h4><p><strong class="headword">w</strong></p><ol>${html}</ol></div>` } } });

  it('reads the senses under a heading that only groups them (draw)', async () => {
    const { sectionsFromPageHtml } = await import('../src/dictionary/wiktionary-page');
    const html = '<li><span class="use-with-mention">Senses relating to pulling.</span><ol><li>To drag, pull.</li><li>To move a body part.</li></ol></li>';
    const entry = entryFrom(sectionsFromPageHtml(page(html)), 'draw', () => false, 'en');
    expect(entry?.definitions.map((d) => d.text)).toEqual(['To drag, pull.', 'To move a body part.']);
  });

  it('reads the senses under an italic heading (tell)', async () => {
    const { sectionsFromPageHtml } = await import('../src/dictionary/wiktionary-page');
    const html = '<li><i>Mental senses related to perceiving</i><ol><li>To count.</li><li>To discern.</li></ol></li><li>To say.</li>';
    const entry = entryFrom(sectionsFromPageHtml(page(html)), 'tell', () => false, 'en');
    expect(entry?.definitions.map((d) => d.text)).toEqual(['To count.', 'To discern.', 'To say.']);
  });

  it('leaves out a lead-in that says what the word goes with (least)', async () => {
    const { sectionsFromPageHtml } = await import('../src/dictionary/wiktionary-page');
    const html = '<li><i>Chiefly preceded by</i> <b><a>the</a></b>: smallest in size.</li>';
    const entry = entryFrom(sectionsFromPageHtml(page(html)), 'least', () => false, 'en');
    expect(entry?.definitions[0]?.text).toBe('smallest in size.');
  });
});

describe("a prefix's senses (u-, Ane 17 Dec 2026)", () => {
  it('puts a sense that is only short for a longer word after the others', () => {
    const entry = entryFrom(
      [{ partOfSpeech: 'Prefix', definitions: ['abbreviation of utviklings- (“development-”)', 'Forms words with a negative, lacking, or opposite meaning.'] }],
      'u-',
      () => false,
      'nb',
    );
    expect(entry?.definitions[0]?.text).toBe('Forms words with a negative, lacking, or opposite meaning.');
  });
});
