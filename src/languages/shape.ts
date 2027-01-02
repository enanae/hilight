/**
 * The shape of a description of a language: one place for what HiLight knows about it. Code asks for the fact, not for
 * the language: not "is this German?" but "does this language write its nouns with a capital?", so that a new language
 * gets the right behaviour from its answers. The rules behind it, and what stays elsewhere, are in
 * docs/language-descriptions.md.
 */

/** Every question needs an answer, so that nobody reads a gap as a "no": 'not checked' says that nobody has looked. */
export type Answer<T> = T | 'no' | 'not checked';
export type YesNo = Answer<'yes'>;

/** The words of an answer that lists some; none where the answer is "no" or "not checked". */
export const listed = <T>(answer: Answer<readonly T[]> | undefined): readonly T[] => (typeof answer === 'object' ? answer : []);

/** An answer that describes something, or undefined where it is "no" or "not checked". */
export const known = <T extends object>(answer: Answer<T> | undefined): T | undefined => (typeof answer === 'object' ? answer : undefined);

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

/** How often the first definition of a word is right, measured on new text (app/language-scores.ts). */
export interface LanguageScore {
  /** Share of words whose first definition fits the sentence, in percent. */
  fit: number;
  /** Share of words whose first definition misleads, in percent. */
  misleading: number;
  /** When it was measured (YYYY-MM-DD). */
  measured: string;
}

/**
 * How well expressions ("sin embargo") and grammar patterns ("tener que" + verb) are marked, measured on text no check
 * or build tool had used before (app/language-scores.ts).
 */
export interface PhraseHelpScore {
  /** Share of marks that are the right expression or pattern, with a definition that fits, in percent. */
  right: number;
  /** Share of marks that point the wrong way (words that only look like the expression, or a wrong sense), in percent. */
  misleading: number;
  /** Common expressions or grammar patterns left unmarked in 25 sentences. */
  missed: number;
  /** Whether the language has a list of grammar patterns at all (src/phrases/patterns/). */
  grammar: boolean;
  /** When it was measured (YYYY-MM-DD). */
  measured: string;
}

export interface Offered {
  name: string;
  starterBook: StarterBookFacts;
  /** Next to none: the start page then offers no link to an empty list (promise D-069; counted 17 December 2026). */
  fewBooksOnGutenberg: YesNo;
  sample: Sample;
  /** A form met in a book and its dictionary form, where one pair says at once what the table of word forms is for. */
  formExample: Answer<readonly [form: string, dictionaryForm: string]>;
  definitionScore: Answer<LanguageScore>;
  phraseScore: Answer<PhraseHelpScore>;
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

export type Alphabet = 'Latin' | 'Cyrillic' | 'Arabic' | 'Devanagari' | 'Thai' | 'Hangul' | 'Chinese characters and kana';

/** Letters that languages with the same alphabet lack, and the share of a text's letters they are at least (any, when absent). */
export interface OwnLetters {
  letters: RegExp;
  leastShare?: number;
}

/** What books call a chapter and a part (text/chapter-words.ts), as pieces of a regular expression. */
export interface HeadingWords {
  /** Words that begin a paragraph of a story so seldom that any word may follow ("Chapter One"). */
  chapter: readonly string[];
  /** Words that stories use for other things too ("Phần lớn", "most of"), so a number must follow. */
  part: readonly string[];
}

export interface Writing {
  alphabet: Alphabet;
  /**
   * Print leaves the short vowels out, so that one spelling is several words and several persons of a verb: رفضت is "she",
   * "I" and "you refused".
   */
  shortVowelsLeftOut: YesNo;
  /** They tell it from other languages in the same alphabet: Ukrainian has і, ї, є and ґ, Russian ы, э, ё and ъ. */
  ownLetters: Answer<OwnLetters>;
  /** 'around the number' in Chinese, Japanese and Korean: 第三章, 제3장. */
  headingWords: Answer<HeadingWords> | 'around the number';
  savedSpelling: Answer<SavedSpelling>;
  /** 'no' where the typeface for the Latin alphabet is used. Its file is src/styles/book-fonts/<code>.css. */
  bookFont: Answer<BookFont>;
  /** 'no' where one character can be a word, and "." is not a full stop. */
  spacesBetweenWords: YesNo;
  rightToLeft: YesNo;
  /** Every noun has one, so a capital inside a sentence says nothing about a name. */
  nounsHaveCapitals: YesNo;
  /**
   * Ordinary words have one in names of several words (Supreme Court, City Council, the Herald), and are explained
   * before a surname or a village spelled the same. Measured on 27 Dec 2026: better for French, Polish, Norwegian and
   * Vietnamese words about as often as worse, and hardly any change in Danish, Swedish, Finnish, Turkish, Russian,
   * Ukrainian and Indonesian, so those keep the name first.
   */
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

/** What is done with a text once it is divided into words, besides what every language needs (text/tokenizer.ts). */
export type StepAfterDividing =
  /** The French "t" put before a pronoun for the sound (a-t-il) is no word. */
  | 'leave out the t of a-t-il'
  /** A word's reading printed after it in brackets, 糞（くそ）, is no word of the text. */
  | 'leave out printed readings'
  /** The syllables of a word stand apart: a list says which make one (text/vietnamese-words.ts). */
  | 'join syllables'
  /** The browser cuts words made of others in two: a list says which are one (text/thai-words.ts). */
  | 'join compounds';

export interface Words {
  afterDividing: Answer<StepAfterDividing>;
  /** Which smaller words a word that the dictionary lacks can be read from: 仏具 from its characters, a Thai word from its words. */
  smallerWords: Answer<'its characters' | 'the words in it'>;
  /** A sentence ends with a space and has no mark after it. */
  sentenceEndsWithSpace: YesNo;
  /**
   * Names whose lower-case word is hardly ever printed with a capital (john "a toilet", peter "penis", mr "millirem"):
   * they are the name wherever they stand, also in a text too short to show it (isBookName).
   */
  surelyNames: Answer<ReadonlySet<string>>;
  /** Short forms before a name, whose full stop does not end the sentence: Mr., Sra. */
  titlesWithFullStop: Answer<readonly string[]>;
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
  /**
   * The feminine often has a page of its own, as a noun: Italian rotta "course" is the feminine of rotto, whose page says
   * "past participle of rompere". The verb is two steps away from the word (dictionary/lemma-definitions.ts).
   */
  readonly feminineHasOwnPage?: true;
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

/**
 * How the language writes two words as one: krig-s-akademi, Frau-en-kirche. A dictionary lacks most of these words but
 * has their parts (dictionary/compounds.ts, which reads every field here).
 */
export interface JoinedWords {
  /** How a word is divided: at a letter, with letters that may join the parts, or between syllables (Korean 연못|물). */
  dividedAt: 'letters' | 'syllables';
  /** The letters that may join the two parts: krig-s-akademi, orm-e-sjel, Frau-en-kirche. */
  linkers?: readonly string[];
  /** The last vowel a first part may drop before the second: Swedish grädd|tårta (grädde), kyrk|klocka (kyrka). */
  droppedVowels?: readonly string[];
  /** Prefixes the dictionary has entries for, and that are no common word of their own (not "for", "til", "over"). */
  prefixes?: ReadonlySet<string>;
  /** Endings that make a word of another word and are spelled like a word of their own, where it hardly ever ends a joined word. */
  suffixes?: ReadonlySet<string>;
  /** First parts with these endings always take a linking s: forsamling-s-hus. */
  linkingSAfter?: readonly string[];
  /** The ending that makes a noun of a verb: its letters are no second part (Danish vedtagelse is not vedta + el). */
  verbalNoun?: RegExp;
  /** The endings of nouns: the second part is almost always one, so selger is the noun, not a form of selge "sell". */
  nounEndings?: readonly string[];
  /** The endings that may follow a doubled consonant (Bet|ten is Bett + en), where the app's rules for endings lack them. */
  endingsAfterDouble?: readonly string[];
  /** The second part is looked up only as it is printed. */
  secondPartAsPrinted?: true;
  /**
   * Only parts that the table of forms knows are trusted, because words change so much that some way to divide an
   * ordinary form nearly always gives two dictionary words (Finnish punotti as pun + otti). The first part is then in
   * its dictionary form, or ends in one of the linkers.
   */
  onlyPartsInTheTable?: true;
  /** The endings of a name that mean "of": Russlands, Deutschlands. English-style 's is taken off in every language. */
  nameGenitives?: readonly string[];
  /** Names are often spelled like two words, and other words have no capital: Danish Billeskov is not "beetle + forest". */
  namesLikeTwoWords?: true;
  /** The table of forms lacks most joined words, so their shorter forms are looked for in the app's own definitions too. */
  mostlyMissingFromTable?: true;
  /** There is a list of words a dictionary divides otherwise than the app would (public/forms/compounds.<language>.txt.gz). */
  recordedSplits?: true;
}

/** Verbs whose particle stands apart from them: "Sie fängt morgen an" is anfangen (text/particle-verbs.ts). */
export interface SeparateParticles {
  /** Alone at the end of the clause (German, Dutch), or right after the verb (Swedish, Norwegian, Danish). */
  stand: 'at the end of the clause' | 'after the verb';
  particles: ReadonlySet<string>;
  /** Verbs never joined with a particle. */
  neverJoined?: ReadonlySet<string>;
  /** Adverbs that are spelled like a verb's form and never are the particle's verb. */
  adverbsLikeVerbs?: ReadonlySet<string>;
  /** Words that a preposition at the end of the clause belongs to: with one of them there, it is no particle. */
  prepositionLeftBehindBy?: ReadonlySet<string>;
  /**
   * Short adverbs that stand between a verb and the particle after it ("slipper ikke inn", isn't let in), and "den",
   * which the treebanks count with the articles and not the pronouns.
   */
  mayStandBetween?: ReadonlySet<string>;
  /**
   * Particles that are also prepositions. After a word in between, one of these is the verb's particle only where it
   * ends the clause ("kjente ham ikke igjen", "får det til."): followed by more words it starts a phrase of its own
   * ("fikk ham til å", "sto han på ski"). Measured on the Bokmål, Talbanken and DDT treebanks (18 Dec 2026): about half
   * of the joins across a pronoun were such phrases.
   */
  alsoPrepositions?: ReadonlySet<string>;
}

/** A letter that print often leaves a sign of out, so that the dictionary has the word under another spelling. */
export type LeftOutOfPrint = 'without hamza' | 'without nukta' | 'without the dots of ё';

/** Words with something written onto them that their table of forms does not list, and the rule that reads them (forms/registry.ts). */
export type MissingFromTable =
  /** Indonesian bukunya "his book" is buku, dibaca "is read" is baca; a word said twice is the word. */
  | 'words with -nya, di- or said twice'
  /** Ukrainian планується is планувати. */
  | 'verbs with -ся'
  /** Turkish edilmiştir is etmek, karşısına is karşı. */
  | 'words with several endings';

/**
 * What is asked for the dictionary word of a word with no page of its own: the table of word forms, or first the word
 * without what looks like an ending. Danish hentede "fetched" without its ending looks like a form of "over, to".
 */
export type AskedForAForm = 'the table first' | 'endings first';

export interface DictionaryForm {
  askedForAForm: Answer<AskedForAForm>;
  otherSpellings: Answer<LeftOutOfPrint>;
  missingFromTable: Answer<MissingFromTable>;
  separateParticles: Answer<SeparateParticles>;
  joinedWords: Answer<JoinedWords>;
  joinedPronouns: Answer<JoinedPronouns>;
  olderSpellings: Answer<OlderSpellings>;
  declinedParticiples: Answer<DeclinedParticiples>;
  agreeingParticiples: Answer<AgreeingParticiples>;
  /** How a verb joined from two looks, where only its last verb changes (forms/last-verb.ts); at least three letters. */
  lastVerb: Answer<RegExp>;
  /**
   * Whether a noun takes an -s that means "of": bestemors, Norwegian for "grandmother's". The table of word forms lists
   * these forms in some languages and leaves them out in others, where the -s is taken off before the table is asked;
   * English writes it with an apostrophe ("grandmother's"), and its table has none of those either.
   */
  genitiveS: Answer<'in the table' | 'not in the table' | 'after an apostrophe'>;
}

/** When a word that is "the" or "her, them" is the article (text/degree-words.ts). */
export type ArticleNotPronoun =
  /**
   * Unless a word that can only stand before a verb comes first: in French a verb has its subject or "ne" before the
   * pronoun, and "sans le savoir" is "without knowing".
   */
  | { unlessAfter: ReadonlySet<string> }
  /** Surely only after a preposition: "de la llama"; "La llama" may be "he calls her". */
  | 'after a preposition';

export interface Definitions {
  /**
   * Where an adjective stands, which tells the class of a word after an article.
   *
   * 'before the noun', which has no capital. Of the words that can be a noun and an adjective or a number, after an
   * article or a noun-after word and before an ordinary word, the share that are not nouns (Universal Dependencies, dev
   * and test, 23 Dec 2026): English 450 of 479, Danish 45 of 47, Norwegian 228 of 240, Swedish 38 of 42, Dutch 54 of 68,
   * Russian 395 of 464, Polish 400 of 501 (24 Dec 2026: красном in "в красном песке" was "a member of the Red Guard").
   * Not Finnish or Turkish, where the count does not say so; German nouns are told by their capital.
   *
   * 'some before the noun': most come after it ("un fuerte deseo", but "un deseo fuerte"). There a word counted before
   * nouns (the before-noun list) is read as the adjective, where an ordinary word follows, and any other word as the
   * noun. Such words are not nouns in Spanish 323 of 329, French 139 of 139, Italian 191 of 191 and Portuguese 78 of 79
   * (26 Dec 2026). "Sentía un fuerte deseo" showed fuerte as "fort, stronghold".
   */
  adjectives: Answer<'before the noun' | 'some before the noun'>;
  articleNotPronoun: Answer<ArticleNotPronoun>;
  /** Adjectives that are another kind of word before a noun: French "un certain temps" is "some time", not "sure". */
  determinersBeforeNoun: Answer<ReadonlySet<string>>;
  /** A noun that is also a number, and the words before it that make it the noun: Norwegian "et tre" is a tree, not "three". */
  nounLikeNumber: Answer<{ noun: string; after: RegExp }>;
  /** A word right before a verb that is a preposition too, so it is missing from the counted list: English "to". */
  infinitiveAfter: Answer<string>;
  /** Whether it says with a noun what English says with a verb (SentenceTranslations.nounsForActs). */
  nounsForActs: YesNo;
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

/** A grammatical person: first, second or third, singular or plural. */
export type Person = '1s' | '2s' | '3s' | '1p' | '2p' | '3p';

/** One reflexive pronoun as printed before (or after) a verb. */
export interface ReflexivePronoun {
  /** The persons whose verb it goes with: "me" with a first-person singular verb. */
  persons: readonly Person[];
  /**
   * The subject pronoun of its person, for a pronoun that is reflexive only with that subject in the clause ("jeg er
   * lei meg"); absent for the third person's, which is reflexive whatever the subject ("seg", "se", "sich").
   */
  subject?: string;
  /**
   * How a sentence begins that leaves its subject out, as messages and speech do: with one of these verbs right before
   * the pronoun ("Gleder meg til helgen"), and nothing before the verb but the words in `after` ("Og har gledet meg").
   * "Gir meg" ("gives me") and the command "Erinnere mich" are about somebody else's doing, so their verbs are not here.
   */
  subjectLeftOut?: { verbs: ReadonlySet<string>; after: ReadonlySet<string> };
  /** Reflexive only right after itself as subject: French "nous nous levons" (alone, "nous" is the subject). */
  doubled?: true;
  /** Reflexive only before lo, la, li, le or ne: Italian "se ne andò" ("se" alone is "if", "ce" alone "there"). */
  pairedOnly?: true;
  /** Not reflexive right before one of these: French "s'il" is "if he". */
  notBefore?: ReadonlySet<string>;
}

export interface ReflexiveFacts {
  /** The pronouns, by printed spelling (lower case, an elided one with its apostrophe: "s'"). */
  pronouns: Readonly<Record<string, ReflexivePronoun>>;
  /** The pronoun as the dictionary writes a reflexive verb with it ("se", "seg", "sich", "się"). */
  dictionary: string;
  /** The dictionary's name for a verb used with its reflexive pronoun: acordar → acordarse, souvenir → se souvenir. */
  name(verb: string): string;
  /** The verb of a reflexive name written joined ("darse": dar, "porsi": porre); null when `word` is none. */
  verbOf(word: string): string | null;
  /** Whether the dictionary writes the pronoun apart, before the verb (French "se rendre compte"). */
  apart?: true;
  /** The helping verbs of a reflexive verb's compound tenses ("se ha dado cuenta", "s'est rendu compte"). */
  helping: readonly string[];
  /** Object pronouns that may stand between the reflexive pronoun and its verb ("se lo puso", "se ne andò"). */
  between: readonly string[];
  /**
   * Endings the verb right after a pronoun of another person than the third has, where the language's endings tell
   * persons apart: Italian "mi fa coraggio" is "it gives me courage", not farsi coraggio ("mi faccio coraggio").
   */
  personEndings?: Readonly<Record<string, RegExp>>;
}

export interface VerbFacts {
  /** How the language's verbs end in their dictionary form. */
  infinitive: RegExp;
  /** The word that marks an infinitive ("zu lesen", "te weten", "å lese"). */
  infinitiveMarker?: string;
  /** Subject pronouns (a listed phrase leaves them out). */
  subjects: readonly string[];
  /** Verbs that make compound tenses with a participle, left out of a phrase's listed form ("s'est assis"). */
  auxiliaries: readonly string[];
  reflexive?: ReflexiveFacts;
  /** "Not", which a book puts inside a phrase and its dictionary entry leaves out ("bryr sig inte om"). */
  not?: readonly string[];
  /** Whether a dictionary writes a verb's phrase with the verb last ("zur Verfügung stellen", "Spaß haben"). */
  verbLast?: true;
  /**
   * Whether the verb stands second in a sentence, so that a selected phrase most often starts with its verb ("bryr sig
   * inte om", "faldt i søvn", "hatte Spaß"): Swedish, Danish, Norwegian, German, Dutch.
   */
  verbSecond?: true;
  /** Whether a phrase is also looked up with every word in its dictionary form (Polish declines a phrase's nouns). */
  allForms?: true;
}

/** How a language's expressions are matched (phrases/expressions.ts). */
export interface ExpressionMatching {
  /** Found with their first word in any form ("dio cuenta" is darse cuenta). */
  anyFormOfFirstWord?: true;
  /** How an expression ends whose last word is a verb, found in any of its forms: Turkish "devam etti" is devam etmek. */
  anyFormOfLastVerb?: RegExp;
  /**
   * A form of that verb which is another word before most words, each with the words it is the verb before: Hindi
   * "मदद की" is helped at the end of a clause, and "काम की देखरेख" is care of the work.
   */
  lastVerbOnlyBefore?: Readonly<Record<string, ReadonlySet<string>>>;
  /**
   * A verb and one grammar word after it ("ir de", "ser como") are mostly their own words: such a two-word
   * expression is found in its own form only.
   */
  twoWordsAsPrinted?: true;
  /** Only an expression that starts with a verb is found in another form of its first word ("melhor dia" is not bom dia). */
  onlyVerbsInAnyForm?: true;
  /** A verb's forms are read off its spelling too, also without its table of forms (phrases/english-verb-forms.ts). */
  verbFormsFromSpelling?: true;
  /**
   * Reflexive verbs written with their pronoun (joined, "darse cuenta", or apart, "se rendre compte") are found with
   * the pronoun before the verb in any person ("me he dado cuenta").
   */
  reflexiveVerbs?: true;
  /** Small words printed longer before a vowel, each with its usual spelling: Italian "in seguito ad un accordo" is in seguito a. */
  beforeVowel?: Readonly<Record<string, string>>;
  /** The dictionary's reflexive pronoun in an expression stands for any person's ("være lei seg" in "er lei meg"). */
  reflexiveInAnyPerson?: true;
  /**
   * Words that are both a verb and a noun: a verb's expression whose first word, as written, stands right after one
   * of these words (an article, a word like "my" or "this", a preposition other than "to") is the noun's words ("the
   * call for statehood", "a book on chess", "arrived on set on Tuesday"), not the verb's expression (held-out
   * English, 14 Dec 2026). A verb's other forms are left alone: "without giving up" is still give up.
   */
  noVerbAfter?: readonly string[];
}

/**
 * The helping verbs whose next word is a participle, and how a participle ends, in a language where many participles are
 * written like a noun or an adjective: Italian "ha seguito" is "followed", not the noun "sequel".
 */
export interface HelpingVerbs {
  /** The forms of "to have", and Italian "been" ("è stata schiacciata"). */
  have: ReadonlySet<string>;
  /** A reflexive pronoun and its form of "to be" ("si è", "s'est"). Not "ci sono", "there are", or "nous sommes", "we are". */
  reflexiveBe: RegExp;
  /** The forms of "to be". */
  be: RegExp;
  /** Adverbs that may stand between the two: "est [vite] partie", "è [già] uscita". */
  adverbsBetween?: ReadonlySet<string>;
  /** The participles of verbs that make their past with "to be" ("è entrata", she went in). */
  afterBe: RegExp;
  participle: RegExp;
  /**
   * Words written like a participle that are none there: nouns after "to have" ("ha torto", is wrong; "il a envie",
   * would like), and the end of "Stati Uniti", whose Stati is also "been".
   */
  nouns: ReadonlySet<string>;
  state?: StateAfterToBe;
}

/** Where a participle says how something is, not what was done: "La porte est fermée", "Estoy cansado". */
export interface StateAfterToBe {
  /** The forms of "to be" (not Danish "blev", "was done") after which it does at the end of its clause: "est fermée par le vent" says what was done. */
  be: RegExp;
  /** The words that may follow it there: "and", "today". */
  followedBy: ReadonlySet<string>;
  /** The forms of a "to be" that says it wherever the participle stands: Spanish and Portuguese estar. */
  always?: RegExp;
  /** Words that are adverbs after that one: "está arriba" (upstairs), not the verb "to dock"; "está cerca" (near), not "fence". */
  adverbs?: ReadonlySet<string>;
  /**
   * Whether any word there may be the adjective, and none is its verb: Swedish "Maten är kall" (cold, not "a calling"),
   * Danish "Han er lærer" (a teacher, not "learns"). A word that is no adjective keeps the order it has.
   */
  anyAdjective?: true;
  /** Participles that are the verb there too: Italian "è iniziato" has begun, not "initiated". */
  butVerb?: RegExp;
}

/** Where an expression's words stand together and are not the expression (phrases/expressions.ts). */
export interface NotThisPhrase {
  /** Meant only where a clause starts: Portuguese "E se chover?" is what if it rains, "e se apaixonou" and fell in love. */
  onlyAtStart?: ReadonlySet<string>;
  /**
   * The last word may belong to the words after instead. Italian "in tutto" is in all, "in tutto il paese" in the whole
   * country; "lo stesso anno" is the same year, "a due agricoltori" at two farmers, and "ci siamo innamorati" we fell in
   * love (14 of the 15 such marks in UD Italian PUD were wrong, 26 Dec 2026).
   */
  onlyAtEnd?: ReadonlySet<string>;
  /**
   * Something else before a given word: Spanish "antes del día" is at sunrise, "antes del día de las elecciones" before
   * election day; Danish "tale ud" is to finish speaking, "tale ud fra" to speak from.
   */
  notBefore?: Readonly<Record<string, ReadonlySet<string>>>;
  /**
   * Something else right after a given word: Portuguese "assim que" is as soon as, "foi assim que" that was how; Italian
   * "ammesso che" is supposing that, "ha ammesso che" admitted that.
   */
  notAfter?: Readonly<Record<string, ReadonlySet<string>>>;
  /**
   * Meant only where one of these words stands earlier in its clause: Portuguese "do que" is "than" after "mais" or
   * "melhor", and "of what" in "esquecer do que aconteceu".
   */
  onlyWithEarlier?: Readonly<Record<string, ReadonlySet<string>>>;
  /** A command or exclamation ("au pied!", to heel) is none before a word for "of" ("au pied de l'escalier"). */
  exclamationNotBefore?: ReadonlySet<string>;
  /**
   * Meant only before a verb of this shape: Portuguese "como se" is "as if" before the past subjunctive ("como se
   * fosse"), but "how one …" before any other verb ("como se chamam", what they are called; held-out novel, 15 Dec).
   * One word may stand between ("como se ele fosse").
   */
  onlyBeforeVerb?: Readonly<Record<string, RegExp>>;
  /** Another expression with this capital: German "ein Paar" is a pair, "ein paar" a few. */
  notWithCapital?: Readonly<Record<string, string>>;
  /**
   * The word for "by" after a passive, the verbs a passive is made with ("be", "become"), and how the past participles
   * end. A passive in -s ("skrives af") needs no helping verb.
   */
  passive?: { by: string; helpers: ReadonlySet<string>; participle: RegExp };
  /**
   * A printed word that does not begin as the expression's verb does is a longer verb that ends in one of its forms:
   * "mottogs vid" is motta (received), not ta vid (held-out Swedish novel, 15 Dec). Not for these verbs, whose forms
   * may begin with another letter ("er": være).
   */
  verbsWithOtherFirstLetter?: ReadonlySet<string>;
  /**
   * The participle of a verb with a particle is one word ("påslagen"), so a strong past participle and the particle
   * after it ("slagen på den marken", beaten on that ground) are not the expression (held-out Swedish novel, 15 Dec).
   */
  strongParticiple?: RegExp;
  /** A verb's form in this ending is no noun after this preposition, or after any: French "en jetant", English "by taking part". */
  verbAfterPreposition?: { preposition?: string; ending: RegExp };
  /** The polite "you", where nouns have a capital, today (German) or in older books (Danish before 1948). */
  politeYou?: string;
  /**
   * A verb's form that is another verb's past unless one of these stands earlier in its clause: Swedish "hon satt på
   * mattan" is sat on the mat (sitta), "har satt på" has turned on (sätta på).
   */
  formOnlyAfter?: Readonly<Record<string, Readonly<Record<string, ReadonlySet<string>>>>>;
  /**
   * A joined verb's particle stands at the end of its clause: "Ich lese mir selbst vor" is vorlesen, not sich lesen. The
   * words that, as conjunctions do, begin the next one: "hört auf zu lachen" stops laughing (aufhören).
   */
  particleEndsClause?: ReadonlySet<string>;
  /** Printed words that are mostly meant as they stand: Dutch "aan het doen" is doing, not the idiom het doen, "to work". */
  mostlyLiteral?: RegExp;
}

export interface Phrases {
  notThisPhrase: Answer<NotThisPhrase>;
  /** A word can carry the end of a grammar pattern: 変えなければ of 変えなければならない, "must". */
  patternEndsInsideWord: YesNo;
  /** What its verbs are like. 'not checked' also where a verb's dictionary form ends like many nouns (Finnish, Turkish). */
  verbs: Answer<VerbFacts>;
  expressionMatching: Answer<ExpressionMatching>;
  participleAfterHelpingVerb: Answer<HelpingVerbs>;
  /**
   * Grammar words written by hand, besides those counted in real text (src/text/grammar/): articles, pronouns,
   * prepositions, conjunctions, helping verbs and the commonest adverbs.
   */
  grammarWords: Answer<ReadonlySet<string>>;
  /** The commonest content words, in their dictionary forms: a match made only of these is not offered. */
  commonestWords: Answer<ReadonlySet<string>>;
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

/** What is taken off the form in the table, and what may then stand in its place: größten, less "en", with "e" is größte. */
export interface ComparedForm {
  takenOff: number;
  endings: ReadonlySet<string>;
}

/** How words are compared, for the word panel's row "more (comparative)" (src/forms/comparison.ts). */
export interface Comparison {
  /** The endings that the table's comparative and superlative take in their turn; the table's own form always counts. */
  comparative?: readonly ComparedForm[];
  superlative?: readonly ComparedForm[];
  /**
   * The comparatives and superlatives that no table has, by how they are spelled: those of the adverbs whose dictionary
   * form has this shape (szybko, szybciej), and with `adjectivesToo` of every word with an adjective's table.
   */
  bySpelling?: { adverbs: RegExp; adjectivesToo?: true; comparative: RegExp; superlative?: RegExp };
  /** The words for "little" and "few": their comparative is less, not more. */
  little: ReadonlySet<string>;
  /** Whether a comparative can be spelled like the plain word before a noun: German schöner in "ein schöner Tag". */
  sameBeforeNoun?: true;
  /** What a printed word is of the plain word with this stem, where the table has no comparative: Finnish vanha-, vanhempi, vanhin. */
  ofStem?: (stem: string, printed: string) => 'comparative' | 'superlative' | null;
}

export interface WordPage {
  /** How names change in their cases: an ending, then what the name may end in instead, most likely first ("-": nothing). Longer endings go first. */
  nameEndings: Answer<readonly string[]>;
  /** The small words written after a hyphen on any word, which the dictionary has without them: Ukrainian послухай-но "just listen". */
  smallWordsAfterHyphen: Answer<readonly string[]>;
  /**
   * Prefixes and endings with a plain meaning that holds in nearly every word they make, written and checked by hand.
   * One not listed shows without a meaning: the dictionary's notes on affixes are grammar talk or the wrong sense.
   */
  prefixesAndEndings: Answer<Readonly<Record<string, string>>>;
  /**
   * The articles that show a noun's gender beside the word (WP4), as a dictionary prints them. `several` is 'no' where a
   * noun in the plural takes none (Norwegian, Swedish, Danish).
   */
  articles: Answer<Articles>;
  /** There is a list of the words nouns are counted with (public/counting/). */
  /** What the word page and the panel show beside a word, besides its article: Polish shows a noun's gender or a verb's partner. */
  besideTheWord: Answer<'plural' | 'hanja' | 'root' | 'gender or partner'>;
  /** How words are compared (bigger, biggest), where a form may be more than the form tables list (src/forms/comparison.ts). */
  comparison: Answer<Comparison>;
  /** What a word said twice adds: 看看 is 看 "a little, give it a go", đo đỏ is a softer đỏ. */
  saidTwice: Answer<'a little' | 'softer'>;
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
  /** Particles are words of their own to the analyser, and are shown as part of the word before them: Japanese 本を. */
  particlesJoinTheWordBefore: YesNo;
}

export interface Practice {
  /** The word choices of a Choose card come from the language's tables of forms. */
  chooseForm: YesNo;
  wordsNeverChange: YesNo;
  /** An infinitive also has a noun's table: "el andar", "le pouvoir". */
  infinitiveAsNoun: YesNo;
  nounsHaveGender: YesNo;
  /**
   * The starts of a word that change the word before it, a kind each: "l'âne" but "le chat", "an apple" but "a pear",
   * "lo zio" but "il cane". A start that goes either way (h in French) is a kind of its own.
   */
  startsThatChangeWordBefore: Answer<readonly RegExp[]>;
}

/** A language HiLight offers. */
export interface LanguageDescription extends LanguageAreas {
  /** The primary subtag of the language: "de". */
  code: string;
}

/** The rest of a language's description, in src/languages/reading/. */
export interface ReadingDescription extends ReadingAreas {
  code: string;
}

/** The questions, by what they are about. */
export interface LanguageAreas {
  offered: Offered;
  writing: Writing;
  words: Words;
  dictionaryForm: DictionaryForm;
  definitions: Definitions;
}

/** The questions asked once a book is open. Their answers are loaded with the book, so that the start page is quick. */
export interface ReadingAreas {
  phrases: Phrases;
  wordPage: WordPage;
  practice: Practice;
}

/** A language a book may be in, of which HiLight may know only a few facts. */
export type LanguageOfABook = Pick<LanguageDescription, 'code'> & {
  [Area in Exclude<keyof LanguageDescription, 'code'>]?: Partial<LanguageDescription[Area]>;
};
