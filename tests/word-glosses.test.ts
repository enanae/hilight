// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { glossEntry, hasWordGlosses, parseGlosses } from '../src/dictionary/word-glosses';

describe('the app\'s own definitions of words Wiktionary lacks', () => {
  it('reads one article a line, most useful first, an article\'s definitions after its part of speech', () => {
    const glosses = parseGlosses('km\tSymbol\tkilometre (symbol)\nkm\tNoun\tdistrict championship\ndit\tAdverb\tthere (to that place)\twhere (to which)\n\n');
    expect(glosses.get('km')).toEqual([
      { partOfSpeech: 'Symbol', text: 'kilometre (symbol)' },
      { partOfSpeech: 'Noun', text: 'district championship' },
    ]);
    expect(glosses.get('dit')?.map((d) => d.text)).toEqual(['there (to that place)', 'where (to which)']);
  });

  it('has Norwegian words such as nødt, dit and tvert, and finds a form by its dictionary form', async () => {
    expect(hasWordGlosses('nb')).toBe(true);
    expect(hasWordGlosses('es')).toBe(false);
    expect((await glossEntry('nb', 'nødt'))?.definitions[0]?.text).toMatch(/oblig|forced/u);
    expect((await glossEntry('nb', 'samvittighet'))?.definitions[0]?.text).toMatch(/conscience/u);
    expect((await glossEntry('nb', 'Dit'))?.word).toBe('Dit');
    const formOf = await glossEntry('nb', 'avgiftene', ['avgift']);
    expect(formOf?.word).toBe('avgift');
    expect(formOf?.definitions[0]?.partOfSpeech).toBe('Noun');
    expect(await glossEntry('nb', 'hus')).toBeNull();
    expect(await glossEntry('es', 'casa')).toBeNull();
  });

  it('has Korean adjectives said twice, defined with "very" (Ane, 14 Dec: 크디큰 was only 크다 "big")', async () => {
    expect(hasWordGlosses('ko')).toBe(true);
    expect((await glossEntry('ko', '크디크다'))?.definitions[0]?.text).toBe('to be very big, large');
    expect((await glossEntry('ko', '젊디젊다'))?.definitions[0]?.partOfSpeech).toBe('Adjective');
    expect(await glossEntry('ko', '크다')).toBeNull();
  });

  it("has the Korean Learners' Dictionary's words Wiktionary lacks (Ane, 14 Dec: 고스란히 showed \"caught\", 능청스럽다 \"and\")", async () => {
    expect((await glossEntry('ko', '고스란히'))?.definitions[0]?.text).toBe('just as it is; in its totality');
    expect((await glossEntry('ko', '능청스럽다'))?.definitions[0]).toEqual({ partOfSpeech: 'Adjective', text: 'sly' });
    expect((await glossEntry('ko', '잡아먹히다'))?.definitions[0]?.text).toBe('be hunted and preyed on');
  });

  it('has words neither Wiktionary nor the learners\' dictionary has, from Kengdic (Ane, 15 Dec: 천운 showed "good", 부지하다 nothing)', async () => {
    expect((await glossEntry('ko', '천운'))?.definitions[0]?.text).toBe('destiny, fortune');
    expect((await glossEntry('ko', '부지하다'))?.definitions[0]).toEqual({ partOfSpeech: 'Verb', text: 'to stick it out, to endure something' });
    // Rows turned around from an English-Korean dictionary are left out: 보여주다 is not "approve".
    expect(await glossEntry('ko', '헌옷')).toBeNull();
  });

  it('has the common four-character idioms none of those defines (17 Dec: 주객전도, 다재다능)', async () => {
    expect((await glossEntry('ko', '다재다능'))?.definitions[0]?.text).toBe('having many talents, being good at many things');
    expect((await glossEntry('ko', '주객전도'))?.definitions[0]?.partOfSpeech).toBe('Noun');
  });

  it('has Danish words English Wiktionary lacks, from DanNet (18 Dec: stråler was split as strå + ler, bilagt as bil + agt)', async () => {
    expect(hasWordGlosses('da')).toBe(true);
    expect((await glossEntry('da', 'stråle'))?.definitions[0]?.text).toMatch(/\bray\b/u);
    expect((await glossEntry('da', 'stråle'))?.definitions.at(-1)).toEqual({ partOfSpeech: 'Verb', text: 'to radiate' });
    // The senses in the dictionary's order, and a word shown once: serie is a series before it is a comic strip.
    expect((await glossEntry('da', 'serie'))?.definitions.map((d) => d.text)).toEqual(['series', 'strip']);
    // A spelling that is another word's form is left to the table of forms: koster is "costs", not "stolen goods".
    expect(await glossEntry('da', 'koster')).toBeNull();
    expect(await glossEntry('da', 'hus')).toBeNull();
  });

  it('has about 1,000 common Danish words neither Wiktionary nor DanNet defines, in our own words (20 Dec 2026)', async () => {
    expect((await glossEntry('da', 'pressemeddelelse'))?.definitions[0]).toEqual({ partOfSpeech: 'Noun', text: 'press release' });
    expect((await glossEntry('da', 'fremover'))?.definitions[0]?.text).toMatch(/from now on/u);
    expect((await glossEntry('da', 'iflg'))?.definitions[0]?.partOfSpeech).toBe('Abbreviation');
    // A form found through the table of forms: pressemeddelelsen is pressemeddelelse.
    expect((await glossEntry('da', 'pressemeddelelsen', ['pressemeddelelse']))?.word).toBe('pressemeddelelse');
    // Our own definition comes before DanNet's where both have the word: antik is mostly "ancient".
    expect((await glossEntry('da', 'antik'))?.definitions[0]?.partOfSpeech).toBe('Adjective');
  });
});
