import { describe, expect, it } from 'vitest';
import { englishBase, fittingSense, ownWords, senseFittingTranslation } from '../src/dictionary/sense-fit';
import { wordClass } from '../src/app/components/word-panel/senses';
import { surely } from '../src/text/sure-class';
import { HELPER_NOT_ENDING } from '../src/text/analysers/japanese-word-class';
import type { DictionaryEntry } from '../src/types';

describe('the meaning the translation fits (F1)', () => {
  const era = ['era, age', 'to be (essentially or identified as)', 'to be (in the passive voice)'];

  it('picks "to be" for era when the translation says "was", not the noun era', () => {
    expect(senseFittingTranslation(era, 'Mrs Potter was the sister of Mrs Dursley, but they had not seen each other…', 'en')).toBe(1);
  });

  it('picks by the words outside brackets, the most shared winning', () => {
    const suave = ['gentle, mild', 'soft, smooth (to the touch)', 'quiet, low (of a sound)'];
    expect(senseFittingTranslation(suave, 'Suddenly he felt something soft brushing his forehead.', 'en')).toBe(1);
  });

  it('reads "it\'s" as "it is": French est is être\'s "to be", not "east"', () => {
    const est = ['east', 'east', 'to be', 'to exist'];
    expect(senseFittingTranslation(est, 'It’s the season of the harvest.', 'en')).toBe(2);
    expect(senseFittingTranslation(est, 'The wind came from the east.', 'en')).toBe(0);
  });

  it('matches a meaning made only of small words by them: "Ein Elefant" is "An elephant", the article, not the numeral', () => {
    expect(senseFittingTranslation(['one', 'the same', 'a, an'], 'An elephant wants to drink water.', 'en')).toBe(2);
  });

  it('counts only what the translation says of a long definition: "were working" is "to work", not "to be effective"', () => {
    const hataraku = ['to work', 'to work properly, to operate; to be effective, to come into play'];
    expect(senseFittingTranslation(hataraku, 'were working', 'en')).toBe(0);
  });

  it('reads square brackets as notes: Italian mangiare is "to eat", not "to gnaw … eat away at"', () => {
    expect(senseFittingTranslation(['to eat [auxiliary avere]', 'to gnaw, to nibble, to eat away at (of insects)'], 'eating', 'en')).toBe(0);
  });

  it('reads "used" as "use", and "leaves" and "lives" as nouns too', () => {
    expect(senseFittingTranslation(['to use; to employ', 'to be used to (to have the habit of)'], 'used', 'en')).toBe(0);
    expect(senseFittingTranslation(['leaf; sheet (of paper)', 'to cover with leaves'], 'leaves', 'en')).toBe(0);
    expect(senseFittingTranslation(['life', 'cost of living'], 'lives', 'en')).toBe(0);
  });

  it('counts a word that a meaning has twice once: "Feuer!" is "fire", not "fire; the act of firing"', () => {
    expect(senseFittingTranslation(['fire (chemical process)', 'fire; the act of firing'], 'Look, fire!', 'en')).toBe(0);
  });

  it('prefers "to burn" to "burning" where the translation says "burns": El fuego quema', () => {
    const quema = ['burning', 'fire; flame', 'to burn'];
    expect(senseFittingTranslation(quema, 'burns', 'en')).toBe(2);
    expect(senseFittingTranslation(quema, 'the burning of waste', 'en')).toBe(0);
    expect(senseFittingTranslation(['burning', 'flame'], 'burns', 'en')).toBe(0);
    // Not one verb for another: Polish dopytywał.
    expect(senseFittingTranslation(['to finish asking', 'to find by asking'], 'asked', 'en')).toBe(0);
    // Arabic سماعه is the noun, also where the translation says "to hear it".
    expect(fittingSense([{ text: 'hearing', partOfSpeech: 'Noun' }, { text: 'to hear', partOfSpeech: 'Verb' }], { whole: 'used to hear it', own: ['hear'], to: 'en', nounsForActs: true })).toBe(0);
  });

  it('finds no fit when the translation shares no word', () => {
    expect(senseFittingTranslation(['house, home', 'household, family'], 'Marta lived by the river.', 'en')).toBe(-1);
  });

  it('takes the usual English endings off', () => {
    expect(['brushing', 'stopped', 'lived', 'flies', 'boxes', 'was', 'children'].map(englishBase)).toEqual(['brush', 'stop', 'liv', 'fly', 'box', 'be', 'child']);
  });

  it('reads "be" beside other words as a helper: doen in "What are you doing?" is "to do", not "to be different"', () => {
    const doen = ['to do', 'to put', 'to give, serve, bring', 'to be different; to make a difference', 'to behave or act in some way'];
    expect(senseFittingTranslation(doen, 'What are you doing?', 'en')).toBe(0);
    const ouvir = ['to be reprimanded, be embarrassed', 'to hear', 'to listen'];
    expect(senseFittingTranslation(ouvir, 'She is listening.', 'en')).toBe(2);
    // Alone, "be" still chooses: stava in "stava facendo" ("was doing"), era as "to exist, there be".
    expect(senseFittingTranslation(['to stay, remain', 'to be doing something'], 'was', 'en')).toBe(1);
    expect(senseFittingTranslation(['Denotes absolute time', 'to exist, there be'], 'it was', 'en')).toBe(1);
  });

  it('needs the translation to say a definition, not one loose word of it (Arabic starter book, 27 Dec 2026)', () => {
    const fits = (meanings: string[], translation: string) => senseFittingTranslation(meanings, translation, 'en');
    expect(fits(['life', 'to be ashamed'], 'was')).toBe(-1);
    expect(fits(['scholarship, study grant', 'additional money given to the employees; bonus, premium'], 'she gave it to her')).toBe(-1);
    expect(fits(['to fall down, to fall', 'to be firm, solid, fortified'], 'are')).toBe(-1);
    expect(fits(['wax', 'to make waterproof or wax-coated'], 'the wax')).toBe(0);
    expect(fits(['work, job', 'to make (someone) an administrator or governor'], 'to make')).toBe(-1);
    expect(fits(['road', 'a transliteration of the English male given name Lewis'], 'Lewis Hamilton won')).toBe(1);
    // One of its wordings is enough, and what stands in brackets does not count against it.
    expect(fits(['to be confirmed', 'to be or become convinced or certain or sure'], 'make sure')).toBe(1);
    expect(fits(['to laugh', 'to make (someone) laugh'], 'make me laugh')).toBe(1);
    expect(fits(['to play (to render (a musical title, by an actor), as in a film)'], 'played')).toBe(0);
    expect(fits(['a male given name, equivalent to English Robert'], 'Robert')).toBe(0);
    expect(fits(['diminutive of цепь (cepʹ) chain, chainlet'], 'chains')).toBe(0);
  });

  it("never picks an editor's note, and matches a description by no words while a sense gives words", () => {
    const lo = [
      { partOfSpeech: 'Pronoun', text: 'him, it' },
      { partOfSpeech: 'Pronoun', text: 'If le or les precedes lo in a clause, it is replaced with se.', note: true as const },
    ];
    expect(fittingSense(lo, { whole: 'I am very sorry.', own: ['sorry'], to: 'en' })).not.toBe(1);
    const krijgen = [
      { partOfSpeech: 'Verb', text: 'to get, to receive' },
      { partOfSpeech: 'Verb', text: 'Used to form a passive sentence with a ditransitive verb', describes: true as const },
    ];
    expect(fittingSense(krijgen, { whole: 'He got a sentence.', own: ['sentence'], to: 'en' })).toBe(-1);
    expect(fittingSense(krijgen, { whole: 'He got a book.', own: ['got'], to: 'en' })).toBe(0);
  });

  it('lets a helper "be" count for nothing when only the whole sentence tells (alla: "to go", not "to be going (to)")', () => {
    const aller = [{ partOfSpeech: 'Verb', text: 'to go' }, { partOfSpeech: 'Verb', text: 'to be going (to); will soon' }];
    const whole = 'She went to the big chair, sat down, and said: "This chair is not comfortable."';
    expect(fittingSense(aller, { whole, own: null, to: 'en' })).toBe(0);
  });

  it("keeps the analyser's sense when only a helper \"be\" is shared (갔었다 went, was: not to be knocked out)", () => {
    const go = [{ partOfSpeech: '', text: 'to go', fromAnalyser: true as const }, { partOfSpeech: 'Verb', text: 'to be knocked out' }];
    expect(fittingSense(go, { whole: 'It was ahead of other countries.', own: ['was', 'ahead'], to: 'en' }, 'Verb')).toBe(0);
    expect(fittingSense(go, { whole: 'He was knocked out.', own: ['was', 'knocked', 'out'], to: 'en' }, 'Verb')).toBe(1);
  });

  it('takes -ing off short verbs: doing, going, dying, lying', () => {
    expect(['doing', 'going', 'dying', 'lying'].map(englishBase)).toEqual(['do', 'go', 'die', 'lie']);
  });

  it('compares other languages word for word', () => {
    expect(senseFittingTranslation(['Haus', 'Familie'], 'Die Familie wohnte am Fluss.', 'de')).toBe(1);
  });
});

describe("the header's class follows the meaning shown", () => {
  const entry = {
    word: 'era',
    lemma: 'ser',
    definitions: [
      { text: 'era, age', partOfSpeech: 'noun' },
      { text: 'first/third-person singular imperfect indicative of ser', partOfSpeech: 'verb', formOf: true, lemma: 'ser' },
    ],
    lemmaDefinitions: [{ text: 'to be (essentially or identified as)', partOfSpeech: 'verb' }],
  } as unknown as DictionaryEntry;

  it('says "verb · ser" for a meaning of ser, and only "noun" for the noun era', () => {
    expect(wordClass(entry, 'era', { text: 'to be (essentially or identified as)', partOfSpeech: 'Verb' })).toBe('verb · ser');
    expect(wordClass(entry, 'era', { text: 'era, age', partOfSpeech: 'Noun' })).toBe('noun');
  });
});

describe('English irregular forms (check of 10 Dec 2026)', () => {
  it('reads "spent", "wore" and "drew" as their verbs, so "Il passa trois jours" is "to spend (time)"', () => {
    expect(['spent', 'wore', 'drew', 'held', 'caught', 'stood'].map(englishBase)).toEqual(['spend', 'wear', 'draw', 'hold', 'catch', 'stand']);
    expect(senseFittingTranslation(['to pass; to go past', 'to cross (a border)', 'to spend (time)'], 'spent', 'en')).toBe(2);
  });

  it('keeps words that are far more often nouns themselves', () => {
    expect(englishBase('ground')).toBe('ground');
    expect(englishBase('was')).toBe('be');
  });
});

describe("a definition's possessive 's (quedarse, 10 Dec 2026)", () => {
  it('is not "is": "Tinggi was silent" does not fit "to kid, to pull someone\'s leg"', () => {
    expect(senseFittingTranslation(["to kid, to pull someone's leg", 'to be (as a result of something), to end up'], 'Tinggi was', 'en')).toBe(1);
  });
});

describe('a translation that fits none of a word\'s rare meanings (través outside "a través de"; 10 Dec 2026)', () => {
  it('stands in when every meaning is marked as hardly used and the word\'s own words fit none', async () => {
    const { onlyRareSenses, translationFitsNoSense } = await import('../src/dictionary/sense-fit');
    const traves = [{ partOfSpeech: 'Noun', text: 'bend, turn', labels: ['uncommon'] }];
    expect(onlyRareSenses(traves)).toBe(true);
    expect(onlyRareSenses([...traves, { partOfSpeech: 'Noun', text: 'crossbeam' }])).toBe(false);
    const through = { whole: 'Harry murmured through the glass.', own: ['through'], to: 'en' };
    expect(translationFitsNoSense(traves, through)).toBe(true);
    expect(translationFitsNoSense(traves, { ...through, own: ['turn'] })).toBe(false);
    expect(translationFitsNoSense(traves, { ...through, own: ['the'] })).toBe(false);
    expect(translationFitsNoSense(traves, null)).toBe(false);
    // Words from either end of the sentence do not overrule the dictionary.
    expect(translationFitsNoSense(traves, { ...through, own: ['are', 'protesters'], places: [2, 14] })).toBe(false);
  });
});

describe('a word the translation keeps', () => {
  it('is kept with its capital and as a whole word, whichever words around it are the dictionary\'s', async () => {
    const { translationKeepsWord } = await import('../src/dictionary/sense-fit');
    const kept = { whole: 'After her release, Peniston took on the role of Glinda.', own: null, to: 'en' };
    expect(translationKeepsWord('Peniston', kept)).toBe(true);
    expect(translationKeepsWord('Glind', kept)).toBe(false);
    expect(translationKeepsWord('release', kept)).toBe(false);
    expect(translationKeepsWord('Entlassung', kept)).toBe(false);
    expect(translationKeepsWord('Peniston', null)).toBe(false);
  });
});

describe('ownWords', () => {
  const said = (...own: string[]) => ownWords({ own, to: 'en' } as unknown as Parameters<typeof ownWords>[0]);

  it("leaves off the words at either end that say nothing, and stands in for nothing when none says something", () => {
    expect(said('nose', 'and')).toBe('nose');
    expect(said('with')).toBeNull();
    expect(said('looked', 'at')).toBe('looked');
    expect(said('put', 'on', 'top')).toBe('put on top');
  });

  it('keeps the analyser’s own sense for the word’s class before the dictionary’s first of that class', () => {
    // Korean 창 in 창 문턱: the analyser gave "window"; Wiktionary's first noun is "spear".
    const senses = [{ text: 'window', partOfSpeech: '', fromAnalyser: true as const }, { text: 'spear, lance, javelin', partOfSpeech: 'Noun' }];
    expect(fittingSense(senses, null, 'Noun')).toBe(0);
    expect(fittingSense(senses, { whole: 'He leaned on the window sill.', own: ['window'], to: 'en' }, 'Noun')).toBe(0);
  });

  it('chooses among a counter\'s senses only for a word after a number (Korean 19일 in a sentence on Japan)', () => {
    const senses = [{ text: 'day', partOfSpeech: '', fromAnalyser: true as const }, { text: 'Japan', partOfSpeech: 'Proper noun' }];
    const japan = { whole: 'He retired in Japan on October 19th.', own: ['Japan'], to: 'en' };
    expect(fittingSense(senses, japan, 'Counter')).toBe(0);
    const degrees = [{ text: 'degree', partOfSpeech: '', fromAnalyser: true as const }, { text: 'also, too', partOfSpeech: 'Particle', ownSense: true as const }];
    expect(fittingSense(degrees, null, 'Counter')).toBe(0);
    expect(fittingSense(degrees, null, 'Particle')).toBe(1);
  });

  it('takes the definition in simple words before a form\'s own rare verb (English spoke: speak, not "to furnish with spokes")', () => {
    const senses = [
      { text: 'To furnish (a wheel) with spokes.', partOfSpeech: 'Verb' },
      { text: 'a bar of a wheel', partOfSpeech: 'Noun', simple: true as const },
      { text: 'to say words', partOfSpeech: 'Verb', of: 'speak', simple: true as const },
    ];
    expect(fittingSense(senses, null, 'verb')).toBe(2);
    expect(fittingSense(senses, null, 'noun')).toBe(1);
  });

  it('takes the definition in simple words over a class with none, but not for a name', () => {
    const senses = [
      { text: 'to make known', partOfSpeech: 'Verb', simple: true as const },
      { text: 'The outer side of a window frame.', partOfSpeech: 'Noun' },
      { text: 'A surname.', partOfSpeech: 'Proper noun' },
    ];
    expect(fittingSense(senses, null, 'noun')).toBe(0);
    expect(fittingSense([senses[0]!, senses[2]!], null, 'proper noun')).toBe(1);
  });
});

describe('an Arabic word written as no verb (24 Dec 2026)', () => {
  const complexity = [
    { text: 'complexity', partOfSpeech: 'Noun' },
    { text: 'making of magic knots', partOfSpeech: 'Noun', of: 'عقد', ofItsRoot: true as const },
  ];
  const translation = { whole: 'making the simplest task very complicated', own: null, to: 'en' };

  it('is not read as the word it is made from because the translation has one of that word\'s other meanings', () => {
    for (const written of ['noun or adjective', 'noun, adjective or adverb']) expect(fittingSense(complexity, translation, written), written).toBe(0);
    // Nor without a class: "making" alone does not say "making of magic knots" (27 Dec 2026).
    expect(fittingSense(complexity, translation)).toBe(-1);
  });

  it('is still read by the word it is a form of', () => {
    const japanese = [{ text: 'Japanese', partOfSpeech: 'Adjective', of: 'ياباني' }, { text: 'the Japanese language', partOfSpeech: 'Noun' }];
    expect(fittingSense(japanese, { whole: 'It is rooted in Japanese', own: ['Japanese'], to: 'en' }, 'noun or adjective')).toBe(0);
  });

  it('is still read by the word it is made from where it has no meaning of its own', () => {
    const only = [{ text: 'verbal noun of عَقَّدَ', partOfSpeech: 'Noun' }, { text: 'to complicate', partOfSpeech: 'Noun', of: 'عقد', ofItsRoot: true as const }];
    expect(fittingSense(only, translation, 'noun or adjective')).toBe(1);
    const making = [{ text: 'to make', partOfSpeech: 'Verb' }, { text: 'verbal noun of جَعَلَ', partOfSpeech: 'Noun' }];
    expect(fittingSense(making, null, 'noun, adjective or adverb'), 'the verb says more than the note').toBe(-1);
  });
});

describe('Japanese そう, "I hear that" in 降るそうだ and "looks" in 降りそうだ', () => {
  const sou = [
    { partOfSpeech: 'Suffix', text: 'looks, seems', ownSense: true as const },
    { partOfSpeech: 'Auxiliary', text: 'I hear that', ownSense: true as const },
  ];
  const seems = { whole: 'It seems to snow tomorrow.', own: ['seems'], to: 'en' };

  it('is the one the grammar says, whatever the translation says', () => {
    expect(fittingSense(sou, seems, HELPER_NOT_ENDING)).toBe(1);
    expect(fittingSense(sou, seems, 'Suffix')).toBe(0);
  });
});

describe('a word whose class the translation speaks against (28 Dec 2026)', () => {
  const senses = (...lines: [string, string][]) => lines.map(([partOfSpeech, text]) => ({ partOfSpeech, text }));
  const said = (word: string) => ({ whole: `It is ${word}.`, own: [word], to: 'en' });

  it('is read by an earlier sense that the translation names: Italian presto is "soon", not "to lend"', () => {
    expect(fittingSense(senses(['Adverb', 'soon'], ['Verb', 'to lend']), said('soon'), 'verb')).toBe(0);
  });

  it('keeps its class where a sense of it fits, or where only a later sense of another class does', () => {
    expect(fittingSense(senses(['Adverb', 'soon'], ['Verb', 'to lend']), said('lend'), 'verb')).toBe(1);
    expect(fittingSense(senses(['Noun', 'change (coins)'], ['Verb', 'to make money']), said('money'), 'noun')).toBe(0);
  });
});

describe('a word that turned into nothing but helping words', () => {
  const line = (partOfSpeech: string, text: string, fromAnalyser?: true) => ({ partOfSpeech, text, ...(fromAnalyser && { fromAnalyser }) });

  it('does not take a verb that says more: Korean 하다 in "had to do" is no "to have, to eat"', () => {
    const senses = [line('Verb', 'to do'), line('Verb', 'to have, to eat'), line('Verb', 'to have to')];
    const said = (own: string[]) => fittingSense(senses, { whole: 'They had to do everything at night.', own, to: 'en' }, 'Verb');
    expect(said(['had'])).toBe(2);
    expect(fittingSense(senses.slice(0, 2), { whole: 'They had to do everything at night.', own: ['had'], to: 'en' }, 'Verb')).toBe(0);
  });

  it('takes a verb that says that helping word itself: "did" is machen, "had" is haber', () => {
    const verbs = (...texts: string[]) => texts.map((text) => ({ partOfSpeech: 'Verb', text }));
    const said = (...own: string[]) => ({ whole: `You ${own.join(' ')} that.`, own, to: 'en' });
    expect(fittingSense(verbs('to make, to produce', 'to do, perform'), said('did'))).toBe(1);
    expect(fittingSense(verbs('to have; forms the perfect tenses', 'to have to'), said('had'))).toBe(0);
  });

  it('keeps the sense its analyser read in the sentence: 한 is "one" where the translation has "An"', () => {
    const senses = [line('', 'one', true), line('Determiner', 'about, around'), line('Determiner', 'one')];
    expect(fittingSense(senses, { whole: 'An elephant will drink water.', own: ['An'], to: 'en' }, 'Determiner')).toBe(0);
  });
});

describe('a class that a rule is sure of (28 Dec 2026)', () => {
  const por = [
    { partOfSpeech: 'Conjunction', text: 'as soon as, when', ownSense: true as const },
    { partOfSpeech: 'Adverb', text: 'enough', ownSense: true as const },
  ];
  const enough = { whole: 'Enough, Lamut asked.', own: ['Enough'], to: 'en' };

  it('is kept whatever the translation says, where a likely class is not: Thai พอ at the start of a clause', () => {
    expect(fittingSense(por, enough, surely('conjunction'))).toBe(0);
    expect(fittingSense(por, enough, 'conjunction')).toBe(1);
  });
});
