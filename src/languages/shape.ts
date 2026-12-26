/**
 * The shape of a description of a language: one place for what HiLight knows about it. Code asks for the fact, not for
 * the language: not "is this German?" but "does this language write its nouns with a capital?", so that a new language
 * gets the right behaviour from its answers. The facts move here a question at a time; what is planned, and the rules
 * behind it, are in docs/language-description/.
 */

/** Every question needs an answer, so that nobody reads a gap as a "no": 'not checked' says that nobody has looked. */
export type Answer<T> = T | 'no' | 'not checked';
export type YesNo = Answer<'yes'>;

/** The words of an answer that lists some; none where the answer is "no" or "not checked". */
export const listed = <T>(answer: Answer<readonly T[]> | undefined): readonly T[] => (typeof answer === 'object' ? answer : []);

/** A number or a choice that came out of a test, with the month it was measured. */
export interface Measured<T> {
  value: T;
  measured: string;
}

/** The free book that comes with a language; where each comes from is in public/starters/SOURCES.md. */
export interface StarterBookFacts {
  /** The title as the book gives it, in its own language. */
  title: string;
  author: string;
  /** The file's name in public/starters/. */
  file: string;
  /**
   * How many stories it holds of each reading level, from level 1, the easiest: the levels each story's page names, as
   * the site it comes from gives them. Its stories are in this order. Left out where the stories have no levels.
   */
  levels?: readonly number[];
  /** How many stories it holds, for a book of stories without levels. */
  stories?: number;
}

/** How the language looks: in the font preview in Settings, on the start page's small drawn page, and in the level samples. */
export interface Sample {
  /** "The quick brown fox jumps over the lazy dog." */
  sentence: string;
  /** Fox and dog: a new word and a word being learned (R16 T1). */
  words: readonly [fox: string, dog: string];
  /** Fox and dog as the sentence writes them, where it uses another form of them. */
  wordsInSentence?: readonly [fox: string, dog: string];
  /** "Aa" in the Latin alphabet, and the language's own letters elsewhere, where "Aa" says nothing about the page. */
  letters: string;
}

export interface Offered {
  name: string;
  starterBook: StarterBookFacts;
  /** Next to none: the start page then offers no link to an empty list (promise D-069; counted 17 December 2026). */
  fewBooksOnGutenberg: YesNo;
  sample: Sample;
}

/** A noun's gender; c is the common gender of Dutch, Swedish and Danish. */
export type Gender = 'm' | 'f' | 'n' | 'c';
/** The article before a noun of this gender; null where that gender has none. */
export type ArticleFor = (gender: Gender, noun: string) => string | null;

/** The rules a language's words are saved and compared by, besides those of every language (text/word-key.ts). */
export interface SavedSpelling {
  /** The locale whose lower case a saved word takes; the language itself when absent. */
  caseLocale?: string;
  /** Marks left out, and what a message to the reader calls them. */
  marksLeftOut?: { marks: RegExp; name: string };
  /** One letter that is also typed as its parts, and that letter as the replacement writes it. */
  letterInParts?: { parts: RegExp; whole: string };
}

/** The language's own typeface for a book, and a letter of it, so that the file with that letter can be asked for by name. */
export interface BookFont {
  family: string;
  sample: string;
}

export interface Writing {
  savedSpelling: Answer<SavedSpelling>;
  /** 'no' where the typeface for the Latin alphabet is used. Its file is src/styles/book-fonts/<code>.css. */
  bookFont: Answer<BookFont>;
  /** 'no' where one character can be a word, and "." is not a full stop. */
  spacesBetweenWords: YesNo;
  rightToLeft: YesNo;
  /** Every noun has one, so a capital inside a sentence says nothing about a name. */
  nounsHaveCapitals: YesNo;
  /** Ordinary words have one in names of several words: Supreme Court, City Council, the Herald. */
  capitalsInLongNames: YesNo;
  /** The marks around a line of the book in History; «» where nobody has looked. */
  quotationMarks: Answer<readonly [opening: string, closing: string]>;
  /** Its commonest little words, by which a book is recognised, with some that the others lack; 'no' where the alphabet is enough. */
  commonWords: Answer<string>;
  /**
   * Little words that a close language spells its own way: Danish af, at, mig, efter, blev for Norwegian av, å, meg,
   * etter, ble. They tell the two apart when the common words leave them level.
   */
  wordsUnlikeNeighbour: Answer<{ neighbour: string; words: string }>;
  /**
   * The side of a column of vertical text the line of an unknown word stands on (story VR5): the left in Japanese, where
   * furigana take the right; the right in Chinese, where a line on the left traditionally marks a name.
   */
  markSideInVerticalText: Answer<'left' | 'right'>;
  /** Its books come in Traditional or in Simplified characters, and the reader chooses which. */
  twoSetsOfCharacters: YesNo;
  /** Where a reading stands: over whole words (pinyin), or over the characters alone and not the kana after them (furigana). */
  readingAboveCharacters: Answer<'words' | 'characters alone'>;
}

export interface Words {
  /** A language pack to download finds its words and their dictionary forms; without it some words are cut in the wrong place or have no definition. */
  needsLanguagePack: YesNo;
  /**
   * Articles and pronouns that attach to the next word with an apostrophe ("l'eau", "dell'arte"). They are split off, so
   * that the word itself is what gets saved and looked up. "aujourd'hui" has none of them and stays whole.
   */
  joinedByApostrophe: Answer<readonly string[]>;
  /**
   * Short words written with an apostrophe in front, which the browser cuts off as punctuation: Dutch 't (het), 's (des:
   * 's avonds), 'n (een), 'k (ik), 'm (hem), 'r (haar), 'ns (eens). Without it they are the letters t, s and n.
   */
  startWithApostrophe: Answer<readonly string[]>;
  /**
   * A hyphen stands only inside a word (Russian кто-то, по-русски; Indonesian words said twice: anak-anak "children"),
   * and a dash, with spaces, between words.
   */
  hyphenJoins: YesNo;
  /** The small words that may stand inside a name of several words: "Juan de la Cruz". */
  smallWordsInNames: Answer<readonly string[]>;
  suggestNames: YesNo;
}

/** A change: what an older spelling has, what the modern one has, and where it may be (null: anywhere). */
export interface SpellingChange {
  from: string;
  to: string;
  /** The letter before must be a vowel (soft consonants: gade, kjøbe, bog), or the change is at the word's end. */
  where?: 'after-vowel' | 'end' | 'after-vowel-end';
}

/** How books from before a spelling reform are read in today's spelling (forms/older-spellings.ts). */
export interface OlderSpellings {
  changes: readonly SpellingChange[];
  /** Words read as their modern ones first. */
  first: Readonly<Record<string, string>>;
  /** Words only an older spelling has, common in any book written in it. */
  hallmarks: ReadonlySet<string>;
  /** Words of `first` that are a common word of their own today, and are read as it in a book in today's spelling. */
  commonToday?: ReadonlySet<string>;
}

/** An ending, and what the name may end in instead, most likely first ('' for nothing). Longer endings go first. */
export type NameEnding = readonly [ending: string, ...endings: string[]];

/** The endings of one kind of participle, and the ending of its first form, which the table lists. */
export interface ParticipleKind {
  /** What stands before the ending ("нн" of построенные). */
  readonly stem: RegExp;
  readonly endings: readonly string[];
  readonly first: string;
  /** The fewest letters before the ending, where short words of other kinds end alike (the name "Пита" is no form of пить "to drink"). */
  readonly shortest?: number;
  /** For an adjective's "more" and "most": the first form is a word of its own, or a form of the adjective. */
  readonly ofAdjective?: true;
}

/** Participles declined as adjectives, of which the table of forms lists the first form alone (forms/participles.ts). */
export interface DeclinedParticiples {
  readonly kinds: readonly ParticipleKind[];
  /** How a verb's dictionary form ends. */
  readonly verb: RegExp;
}

/** Participles that agree with a noun, whose forms follow the word the participle itself follows (forms/participle-rows.ts). */
export interface AgreeingParticiples {
  /** The endings that agree with a noun, and what the participle's first form has in their place. */
  readonly endings: readonly string[];
  readonly first: string;
  /** Whether a word in its first form is this verb's participle: a noun made from a verb ends alike (Italian canto "song", cantare). */
  readonly isParticipleOf: (word: string, verb: string) => boolean;
}

/** Pronouns written onto the end of a verb: Spanish dámelo is da "give" + me + lo. */
export interface JoinedPronouns {
  /** Longest first (so that "nos" is not read as n + os), each with what it stands for. */
  pronouns: readonly (readonly [pronoun: string, meaning: string])[];
  /** Portuguese writes one before each pronoun: dá-lo. */
  withHyphen: boolean;
  /** Whether they are taken off a spelling the table of forms does not know, to find its verb (forms/enclitics.ts). */
  takenOffForTheTable: boolean;
  /** How an infinitive ends, the dictionary form of a verb. */
  infinitive: RegExp;
}

export interface DictionaryForm {
  joinedPronouns: Answer<JoinedPronouns>;
  olderSpellings: Answer<OlderSpellings>;
  declinedParticiples: Answer<DeclinedParticiples>;
  agreeingParticiples: Answer<AgreeingParticiples>;
  /** How a verb joined from two looks, where only its last verb changes (forms/last-verb.ts); at least three letters. */
  lastVerb: Answer<RegExp>;
  /**
   * Whether a noun takes an -s that means "of": bestemors, Norwegian for "grandmother's". The table of word forms lists
   * these forms in some languages and leaves them out in others, where the -s is taken off before the table is asked.
   */
  genitiveS: Answer<'in the table' | 'not in the table'>;
  /** How names change in their cases; longer endings go first. */
  nameEndings: Answer<readonly NameEnding[]>;
}

export interface Definitions {
  nameOnWiktionary: string;
  /**
   * A sister written standard Wiktionary also files words of the language under, read when the language's own entry is
   * missing: a Norwegian book may be written in Nynorsk (ikkje, eg, kva).
   */
  secondNameOnWiktionary: Answer<{ code: string; name: string }>;
  /**
   * Whether the page is asked for together with the definition service, which seldom has the words of running text in
   * some languages. Of 16 words it had 1 in Chinese, 5 in Korean, 7 in German and all in Spanish.
   */
  askForPageAtOnce: Answer<Measured<'yes' | 'no'>>;
  /** Whether the search finds the right dictionary form far more often than a wrong one (see wiktionary-search.ts). */
  searchFindsForm: Answer<Measured<'yes' | 'no'>>;
}

/** A pronoun that is several persons, told apart by the verb beside it (app/pronoun-person.ts). */
export interface PronounForSeveral {
  /** The spellings that are several persons, in lower case. */
  pronouns: ReadonlySet<string>;
  /** Subject pronouns: one of them before the pronoun in its clause makes it the verb's object. */
  subjects: ReadonlySet<string>;
  /**
   * Words that open a clause whose verb comes last ("dass sie nach Hause gingen", "die sie kannte"): there the word
   * after the pronoun is not its verb.
   */
  verbLast: ReadonlySet<string>;
  /** The plural of "to be", which ends in no -en ("sind"). */
  pluralBe: ReadonlySet<string>;
  /** Whether a capital inside the sentence makes it the polite "you" (German "Sie"). */
  politeCapital: boolean;
}

export interface Phrases {
  pronounForSeveral: Answer<PronounForSeveral>;
  /** Words are often one or two characters long, so a short word is as often a noun (人) as a grammar word (的). */
  manyShortWords: YesNo;
}

export interface Articles {
  one: ArticleFor;
  several: ArticleFor | 'no';
  /** Whether a feminine noun takes the masculine article, which then does not show its gender: el agua. */
  masculineBeforeFeminine?: (noun: string) => boolean;
}

/** One family word: who it is said to, and the word that person answers with. */
export interface AddressWord {
  /** The word, as written ("anh"); a second spelling used in the South after a slash ("bố/ba"). */
  word: string;
  /** Who the word is said to, in plain English: one short line, as the table shows it beside the words. */
  who: string;
  /** The words the person called so calls you back. */
  answers: readonly string[];
}

/** One age group, older than the reader or younger, in order from the oldest. */
export interface AddressGroup {
  /** Whether the group is older than the one speaking. */
  older: boolean;
  words: readonly AddressWord[];
}

export interface WordPage {
  /**
   * The articles that show a noun's gender beside the word (WP4), as a dictionary prints them. `several` is 'no' where a
   * noun in the plural takes none (Norwegian, Swedish, Danish).
   */
  articles: Answer<Articles>;
  /** There is a list of the words nouns are counted with (public/counting/). */
  measureWords: YesNo;
  /**
   * A word's history is shown as the characters it is written with, each with its reading and meaning, where its page
   * tells of no parts or steps: the characters printed in the book, or the Hanja a Korean word can be written with.
   */
  historyThroughCharacters: Answer<'as printed' | 'as Hanja'>;
  /** Family words are used for "I" and "you", also to strangers: the words, older people first. */
  familyWordsForYou: Answer<readonly AddressGroup[]>;
  /** The verb and what the sentence turns on often come at its end, and a word is a character or two. */
  wholeSentenceInPanel: YesNo;
}

export interface Practice {
  /** The word choices of a Choose card come from the language's tables of forms. */
  chooseForm: YesNo;
  wordsNeverChange: YesNo;
  /** An infinitive also has a noun's table: "el andar", "le pouvoir". */
  infinitiveAsNoun: YesNo;
  nounsHaveGender: YesNo;
}

/** A language HiLight offers. */
export interface LanguageDescription extends LanguageAreas {
  /** The primary subtag of the language: "de". */
  code: string;
}

/** The questions, by what they are about. */
export interface LanguageAreas {
  offered: Offered;
  writing: Writing;
  words: Words;
  dictionaryForm: DictionaryForm;
  definitions: Definitions;
  phrases: Phrases;
  wordPage: WordPage;
  practice: Practice;
}

/** A language a book may be in, of which HiLight may know only a few facts. */
export type LanguageOfABook = Pick<LanguageDescription, 'code'> & {
  [Area in Exclude<keyof LanguageDescription, 'code'>]?: Partial<LanguageDescription[Area]>;
};
