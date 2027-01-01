// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseUsualSenses, useUsualSenses, withUsualSenses } from '../src/dictionary/usual-senses';
import type { DictionaryEntry } from '../src/types';

const entry = (word: string, texts: string[], more: Partial<DictionaryEntry> = {}): DictionaryEntry => ({
  word,
  phonetic: '',
  definitions: texts.map((text) => ({ text, partOfSpeech: 'Verb' })),
  ...more,
});
const texts = (found: DictionaryEntry) => found.definitions.map((d) => d.text);

describe('usual senses', () => {
  useUsualSenses('de', '# comment\naufhören\tstop\nAufnahme\trecording\nbleiben\tstay\n');

  it('reads the file', () => {
    expect(parseUsualSenses('# c\nx\tto stop\n\nbad line\n').get('x')).toEqual({ said: ['to', 'stop'], written: [] });
  });

  it('puts them before a line that makes the dictionary form a form of a third word (şarkıyı: şarkı, also "of şark")', () => {
    useUsualSenses('tr', 'şarkı\tNoun\tsong\n');
    const pointer = { partOfSpeech: 'Noun', text: 'accusative singular of şark', formOf: true, lemma: 'şark' } as const;
    const given: DictionaryEntry = { word: 'şarkıyı', phonetic: '', definitions: [], lemma: 'şarkı', lemmaDefinitions: [pointer, { partOfSpeech: 'Noun', text: 'song' }] };
    expect(withUsualSenses('tr', 'şarkıyı', given).lemmaDefinitions?.map((d) => d.text)).toEqual(['song', pointer.text]);
    expect(texts(withUsualSenses('tr', 'şarkı', { word: 'şarkı', phonetic: '', definitions: [pointer] }))).toEqual([pointer.text, 'song']);
  });

  it('names the dictionary form HiLight\'s own words belong to, where the word is a form of more than one (языке)', () => {
    useUsualSenses('ru', 'язык\tNoun\tlanguage\n');
    const entry: DictionaryEntry = {
      word: 'языке',
      phonetic: '',
      definitions: [],
      lemma: 'язык',
      lemmaDefinitions: [
        { partOfSpeech: 'Noun', text: 'prisoner for interrogation', of: 'язык' },
        { partOfSpeech: 'Noun', text: 'a rarer word', of: 'языка' },
      ],
    };
    expect(withUsualSenses('ru', 'языке', entry).lemmaDefinitions).toEqual([
      { partOfSpeech: 'Noun', text: 'language', of: 'язык' },
      ...entry.lemmaDefinitions!,
    ]);
  });

  it('puts HiLight\'s own words for a sense before the dictionary\'s senses, after a form line, and only once', () => {
    useUsualSenses('nl', 'beeld\tNoun\tpicture\nbeeld\tNoun\tstatue\n');
    const given: DictionaryEntry = {
      word: 'beelden',
      phonetic: '',
      definitions: [{ text: 'plural of beeld', partOfSpeech: 'Noun', formOf: true }],
      lemma: 'beeld',
      lemmaDefinitions: [{ text: 'digital photograph', partOfSpeech: 'Noun' }],
    };
    const shown = withUsualSenses('nl', 'beelden', given);
    expect(texts(shown)).toEqual(['plural of beeld']);
    expect(shown.lemmaDefinitions?.map((d) => d.text)).toEqual(['picture', 'statue', 'digital photograph']);
    expect(shown.lemmaDefinitions?.some((d) => d.ownSense)).toBe(false);
    expect(withUsualSenses('nl', 'beelden', shown)).toBe(shown);
    // A sense the dictionary has in the same words further down is moved, not said twice.
    const lower = { word: 'beeld', phonetic: '', definitions: ['digital photograph', 'picture'].map((text) => ({ text, partOfSpeech: 'Noun' })) };
    expect(texts(withUsualSenses('nl', 'beeld', lower))).toEqual(['picture', 'statue', 'digital photograph']);
  });

  it('puts the usual sense first', () => {
    expect(texts(withUsualSenses('de', 'aufhören', entry('aufhören', ['to listen up', 'to stop; to quit; to cease'])))).toEqual(['to stop; to quit; to cease', 'to listen up']);
  });

  it('keeps own short definitions and form lines where they were', () => {
    const given: DictionaryEntry = {
      word: 'Aufnahme',
      phonetic: '',
      definitions: [
        { text: 'admission', partOfSpeech: 'Noun', ownSense: true },
        { text: 'plural of Aufnahm', partOfSpeech: 'Noun', formOf: true },
        { text: 'reception', partOfSpeech: 'Noun' },
        { text: 'recording (of sound)', partOfSpeech: 'Noun' },
      ],
    };
    expect(texts(withUsualSenses('de', 'Aufnahme', given))).toEqual(['admission', 'plural of Aufnahm', 'recording (of sound)', 'reception']);
  });

  it('leaves an own short definition in its place where the usual sense says the same (Danish bo: "to live", not "nest")', () => {
    useUsualSenses('da', 'bo\tVerb\tto live');
    const bo: DictionaryEntry = {
      word: 'bo',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Verb', text: 'to live', ownSense: true },
        { partOfSpeech: 'Noun', text: 'nest', ownSense: true },
        { partOfSpeech: 'Verb', text: 'to dwell' },
      ],
    };
    const shown = withUsualSenses('da', 'bo', bo).definitions;
    expect(shown.map((d) => [d.text, d.ownSense])).toEqual([['to live', true], ['nest', true], ['to dwell', undefined]]);
  });

  it('reorders the dictionary form\'s senses by its own line', () => {
    const given = entry('blieb', [], { lemma: 'bleiben', lemmaDefinitions: [{ text: 'to remain', partOfSpeech: 'Verb' }, { text: 'to stay', partOfSpeech: 'Verb' }] });
    expect(withUsualSenses('de', 'blieb', given).lemmaDefinitions?.map((d) => d.text)).toEqual(['to stay', 'to remain']);
  });

  it('changes nothing without a line, a matching sense, or a file', () => {
    const plain = entry('gehen', ['to go']);
    expect(withUsualSenses('de', 'gehen', plain)).toBe(plain);
    const none = entry('aufhören', ['to listen up', 'to hear']);
    expect(withUsualSenses('de', 'aufhören', none)).toBe(none);
    const first = entry('aufhören', ['to stop', 'to listen up']);
    expect(withUsualSenses('de', 'aufhören', first)).toBe(first);
    const elsewhere = entry('aufhören', ['to listen up', 'to stop']);
    expect(withUsualSenses('xx', 'aufhören', elsewhere)).toBe(elsewhere);
  });

  it('needs the whole word, not a part of one', () => {
    const given = entry('aufhören', ['to listen up', 'to stopper']);
    expect(withUsualSenses('de', 'aufhören', given)).toBe(given);
  });
});

describe('usual senses of Chinese characters', () => {
  // As src/dictionary/usual-senses/zh-characters.txt has them: the meaning each character's family shares.
  useUsualSenses('zh', '河\triver\n学\tto learn\n');
  const he = ['Yellow River, Huang He (a major river in northern China)', 'river, especially a smaller river', 'streamside; riverside', 'Milky Way'];

  it('puts the sense that starts with the words before an earlier one that only holds them', () => {
    // Ane, 17 Dec 2026: 河 showed "Yellow River, Huang He" as its definition.
    expect(texts(withUsualSenses('zh', '河', entry('河', he)))[0]).toBe('river, especially a smaller river');
  });

  it('reads "to" in the file and in the definition alike', () => {
    expect(texts(withUsualSenses('zh', '学', entry('学', ['to imitate', 'school (of thought)', 'to learn; to study'])))[0]).toBe('to learn; to study');
  });

  it('ships a line for 河 and 江', () => {
    const file = parseUsualSenses(readFileSync('src/dictionary/usual-senses/zh-characters.txt', 'utf8'));
    expect(file.get('河')?.said).toEqual(['river']);
    expect(file.get('江')?.said).toEqual(['river']);
  });
});

describe('usual senses of English words (18 Dec 2026)', () => {
  const file = parseUsualSenses(readFileSync('src/dictionary/usual-senses/en.txt', 'utf8'));

  it('ships lines for words whose first sense is old or rare', () => {
    // Wiktionary's first sense of fix is "to pierce", of hard "solid and firm".
    expect(file.get('fix')?.said).toEqual(['to', 'mend']);
    expect(file.get('watch')?.said).toEqual(['to', 'look', 'at']);
  });

  it('puts the usual sense first', () => {
    useUsualSenses('en', 'fix\tto mend\n');
    expect(texts(withUsualSenses('en', 'fix', entry('fix', ['To pierce; now generally replaced by transfix.', 'To attach; to affix.', 'To mend, to repair.'])))[0]).toBe('To mend, to repair.');
  });
});

describe('usual senses of Arabic words checked against modern news (18 Dec 2026)', () => {
  const text = readFileSync('src/dictionary/usual-senses/ar.txt', 'utf8');
  const file = parseUsualSenses(text);

  it('keeps the earlier lines and adds the checked ones', () => {
    expect(file.get('أصبح')?.said).toEqual(['become']);
    // In HiLight's own words since 24 Dec 2026.
    expect(file.get('شكل')?.written[0]).toEqual({ partOfSpeech: 'Noun', text: 'shape, form; way' });
    expect(file.get('صفق')?.said).toEqual(['clap']);
    for (const line of readFileSync('tools/usual-senses-checked-ar.txt', 'utf8').split('\n')) {
      if (line && !line.startsWith('#')) expect(text).toContain(line);
    }
  });

  it('puts the usual sense first', () => {
    useUsualSenses('ar', text);
    const verb = entry('شكل', ['to be ambiguous', 'to form, to shape']);
    const shape = { ...verb, definitions: [...verb.definitions, { partOfSpeech: 'Noun', text: 'shape, form, figure' }] };
    expect(texts(withUsualSenses('ar', 'شكل', shape))[0]).toBe('shape, form; way');
    // Printed as شَكَّلَ, the entry has the verb's lines only.
    expect(texts(withUsualSenses('ar', 'شكل', verb))[0]).toBe('to form, to make up');
    const clap = entry('صفق', ['to slap, to smack', 'to set into motion', 'to flap, to clap']);
    expect(texts(withUsualSenses('ar', 'صفق', clap))[0]).toBe('to flap, to clap');
  });
});

describe('old and rare senses (24 Dec 2026)', () => {
  const entry = (...definitions: DictionaryEntry['definitions']): DictionaryEntry => ({ word: 'luna', phonetic: '', definitions });
  const first = (given: DictionaryEntry) => {
    useUsualSenses('xx', '');
    return withUsualSenses('xx', 'luna', given).definitions[0]!.text;
  };
  const old = { partOfSpeech: 'Noun', text: 'a month', labels: ['archaic, literary'] };

  it('gives a sense still used first ("moon", not the archaic "month")', () => {
    expect(first(entry(old, { partOfSpeech: 'Noun', text: 'moon' }))).toBe('moon');
  });

  it('keeps the old sense where the others are coarse, only point to another word, or are another word’s', () => {
    expect(first(entry(old, { partOfSpeech: 'Noun', text: 'bum', labels: ['vulgar'] }))).toBe('a month');
    expect(first(entry(old, { partOfSpeech: 'Noun', text: 'alternative spelling of lunna' }))).toBe('a month');
    expect(first(entry(old, { partOfSpeech: 'Verb', text: 'to look', of: 'lunare' }))).toBe('a month');
    expect(first(entry(old, { partOfSpeech: 'Proper noun', text: 'a female given name' }))).toBe('a month');
  });

  it('keeps a sense that lives on somewhere', () => {
    expect(first(entry({ ...old, labels: ['dated outside Canada'] }, { partOfSpeech: 'Noun', text: 'moon' }))).toBe('a month');
  });
});

describe('a spelling that is a word of its own and a form of another (25 Dec 2026)', () => {
  it('has the other word’s usual sense first too (Hindi मिल: "mill", and the stem of मिलना)', () => {
    useUsualSenses('xx', 'melna\tfound\nmal\tgrain');
    const entry: DictionaryEntry = {
      word: 'mal',
      phonetic: '',
      definitions: [{ partOfSpeech: 'Noun', text: 'mill' }],
      lemmaDefinitions: [
        { partOfSpeech: 'Verb', text: 'to meet', of: 'melna' },
        { partOfSpeech: 'Verb', text: 'to be found', of: 'melna' },
        { partOfSpeech: 'Noun', text: 'a thing', of: 'other' },
      ],
    };
    expect(withUsualSenses('xx', 'mal', entry).lemmaDefinitions!.map((d) => d.text)).toEqual(['to be found', 'to meet', 'a thing']);
  });

  it('leaves the other word’s senses as they are when the usual one is of another class (Norwegian fløy: the verb fly, not "plane")', () => {
    useUsualSenses('xx', 'fly\tNoun\tplane');
    const entry: DictionaryEntry = {
      word: 'floy',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'a wing' },
        { partOfSpeech: 'Verb', text: 'past of fly', lemma: 'fly', formOf: true },
      ],
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to fly', of: 'fly' }],
    };
    expect(withUsualSenses('xx', 'floy', entry).lemmaDefinitions!.map((d) => d.text)).toEqual(['to fly']);
  });
});

describe('an Indonesian verb made from a noun (26 Dec 2026)', () => {
  const pile: DictionaryEntry = { word: 'tumpuk', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'pile' }, { partOfSpeech: 'Verb', text: 'to stack' }] };

  it('has the verb first: menumpuk and ditumpuk are "to stack", tumpuk "pile"', () => {
    useUsualSenses('id', 'x\ty');
    expect(texts(withUsualSenses('id', 'menumpuk', pile))).toEqual(['to stack', 'pile']);
    expect(texts(withUsualSenses('id', 'ditumpuk', pile))).toEqual(['to stack', 'pile']);
    expect(texts(withUsualSenses('id', 'tumpuk', pile))).toEqual(['pile', 'to stack']);
  });
});
