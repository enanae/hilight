/**
 * What each language's verbs are like, in one place: how a verb's dictionary form ends, its subject pronouns and
 * helping verbs, how its reflexive pronouns work and how a dictionary writes a reflexive verb, and where the verb stands.
 * Every part of the app that reads verbs takes these facts from here: the phrase lookup (phrases/dictionary.ts), the
 * expression matcher (phrases/expressions.ts), the pronominal verb before a form (dictionary/pronominal.ts), verbs
 * with pronouns joined to their end (dictionary/joined-pronouns.ts) and the grammar lists' reflexive line
 * (tools/build-grammar-words.ts). Until 14 Dec 2026 each kept its own copy, and the copies disagreed; where they did,
 * the fact chosen is noted with why. Pure data and small helpers: no imports.
 */
import { primaryLanguage } from './word-key';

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
  /** Reflexive only right after itself as subject: French "nous nous levons" (alone, "nous" is the subject). */
  doubled?: true;
  /** Reflexive only before lo, la, li, le or ne: Italian "se ne andò" ("se" alone is "if", "ce" alone "there"). */
  pairedOnly?: true;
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
  /** How expressions are matched (phrases/expressions.ts). */
  expressions?: ExpressionMatching;
}

/** How a language's expressions are matched (phrases/expressions.ts). */
export interface ExpressionMatching {
    /** Found with their first word in any form ("dio cuenta" is darse cuenta). */
    anyFormOfFirstWord?: true;
    /**
     * A verb and one grammar word after it ("ir de", "ser como") are mostly their own words: such a two-word
     * expression is found in its own form only.
     */
    twoWordsAsPrinted?: true;
    /** Only an expression that starts with a verb is found in another form of its first word ("melhor dia" is not bom dia). */
    onlyVerbsInAnyForm?: true;
    /**
     * Reflexive verbs written with their pronoun (joined, "darse cuenta", or apart, "se rendre compte") are found with
     * the pronoun before the verb in any person ("me he dado cuenta").
     */
    reflexiveVerbs?: true;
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

const third = (): ReflexivePronoun => ({ persons: ['3s', '3p'] });
const person = (persons: Person, subject: string, more: Partial<ReflexivePronoun> = {}): ReflexivePronoun => ({ persons: [persons], subject, ...more });

const FACTS: Readonly<Record<string, VerbFacts>> = {
  es: {
    // reír, oír end in -ír.
    infinitive: /(?:ar|er|ir|ír)$/u,
    subjects: ['yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'vosotros', 'vosotras', 'ellos', 'ellas', 'ustedes'],
    auxiliaries: ['haber'],
    reflexive: {
      // The counted list also had "usted=tú" and "nosotros": a subject, never a reflexive pronoun.
      pronouns: { se: third(), me: person('1s', 'yo'), te: person('2s', 'tú'), nos: person('1p', 'nosotros'), os: person('2p', 'vosotros') },
      dictionary: 'se',
      name: (verb) => `${verb}se`,
      verbOf: (word) => /^(.+(?:ar|er|ir|ír))se$/u.exec(word)?.[1] ?? null,
      helping: ['haber'],
      between: ['lo', 'la', 'los', 'las', 'le', 'les'],
    },
    expressions: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true },
  },
  pt: {
    // compor, propor and pôr are verbs too: one copy left out -or, another -ir; none ends in -ur.
    infinitive: /(?:ar|er|ir|or|ôr)$/u,
    subjects: ['eu', 'tu', 'você', 'ele', 'ela', 'nós', 'vós', 'vocês', 'eles', 'elas'],
    auxiliaries: ['ter', 'haver'],
    reflexive: {
      // "vos" is rare today, but books have it: one copy had it, the matcher's did not.
      pronouns: { se: third(), me: person('1s', 'eu'), te: person('2s', 'tu'), nos: person('1p', 'nós'), vos: person('2p', 'vós') },
      dictionary: 'se',
      name: (verb) => `${verb}-se`,
      verbOf: (word) => /^(.+(?:ar|er|ir|or|ôr))-se$/u.exec(word)?.[1] ?? null,
      helping: ['ter', 'haver'],
      between: ['o', 'a', 'os', 'as', 'lhe', 'lhes'],
      // "me lembro", "me lembrei", "me lembrava"; "me deram" (they gave me) is not dar-se.
      personEndings: { me: /(?:o|ei|i|va|ia)$/u, nos: /mos$/u },
    },
    expressions: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true },
  },
  it: {
    // The matcher's /r[ei]$/ also took words in -ri ("fuori"); porre, condurre end in -rre.
    infinitive: /(?:are|ere|ire|rre)$/u,
    subjects: ['io', 'tu', 'lui', 'lei', 'noi', 'voi', 'loro'],
    auxiliaries: ['avere', 'essere'],
    reflexive: {
      pronouns: {
        si: third(),
        mi: person('1s', 'io'),
        ti: person('2s', 'tu'),
        ci: person('1p', 'noi'),
        vi: person('2p', 'voi'),
        // The forms before lo, la, li, le, ne: one copy took "se" and "ce" alone too, where they are "if" and "there".
        se: { persons: ['3s', '3p'], pairedOnly: true },
        me: person('1s', 'io', { pairedOnly: true }),
        te: person('2s', 'tu', { pairedOnly: true }),
        ce: person('1p', 'noi', { pairedOnly: true }),
        ve: person('2p', 'voi', { pairedOnly: true }),
      },
      dictionary: 'si',
      // porre → porsi, condurre → condursi (one copy gave "porrsi"); ricordare → ricordarsi.
      name: (verb) => (verb.endsWith('rre') ? `${verb.slice(0, -2)}si` : `${verb.slice(0, -1)}si`),
      // ricordarsi → ricordare, porsi → porre (the matcher's copy gave "pore").
      verbOf: (word) => {
        const found = /^(.+)rsi$/u.exec(word);
        if (!found) return null;
        return /[aei]$/u.test(found[1]!) ? `${found[1]}re` : `${found[1]}rre`;
      },
      // A reflexive verb's compound tenses take essere only ("si è ricordato"); the matcher's copy also had avere.
      helping: ['essere'],
      between: ['lo', 'la', 'li', 'le', 'ne'],
      // "fanno", "parlano", "vedono" are the third person plural; "sono" is also "I am".
      personEndings: { mi: /^sono$|(?<!nn|an|on)o$|i$/u, ti: /i$/u, ci: /mo$/u, vi: /te$/u },
    },
    expressions: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true },
  },
  fr: {
    // -oir (voir, pouvoir) ends in -ir.
    infinitive: /(?:er|ir|re)$/u,
    subjects: ['je', "j'", 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles'],
    auxiliaries: ['avoir', 'être'],
    reflexive: {
      // The counted list had "lui-même" (an emphatic pronoun, no reflexive) and lacked "te".
      pronouns: {
        se: third(),
        "s'": third(),
        me: person('1s', 'je'),
        "m'": person('1s', 'je'),
        te: person('2s', 'tu'),
        "t'": person('2s', 'tu'),
        nous: person('1p', 'nous', { doubled: true }),
        vous: person('2p', 'vous', { doubled: true }),
      },
      dictionary: 'se',
      name: (verb) => (/^[aeiouhâéèêîôû]/iu.test(verb) ? `s'${verb}` : `se ${verb}`),
      verbOf: () => null,
      apart: true,
      // A reflexive verb's compound tenses take être only ("il s'est rendu compte"); other verbs avoir.
      helping: ['être'],
      between: ['le', 'la', 'les', "l'", 'en', 'y'],
    },
    expressions: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true },
  },
  de: {
    verbSecond: true,
    infinitiveMarker: 'zu',
    infinitive: /(?:en|ern|eln)$|^(?:sein|tun)$/u,
    subjects: ['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr'],
    auxiliaries: ['haben', 'sein', 'werden'],
    reflexive: {
      // The dative ones too ("ich habe mir das gedacht"): the phrase copy had only the accusative.
      pronouns: { sich: third(), mich: person('1s', 'ich'), mir: person('1s', 'ich'), dich: person('2s', 'du'), dir: person('2s', 'du'), uns: person('1p', 'wir'), euch: person('2p', 'ihr') },
      dictionary: 'sich',
      name: (verb) => `sich ${verb}`,
      verbOf: () => null,
      apart: true,
      helping: ['haben'],
      between: [],
    },
    not: ['nicht'],
    verbLast: true,
    expressions: { anyFormOfFirstWord: true, onlyVerbsInAnyForm: true, reflexiveInAnyPerson: true },
  },
  nl: {
    verbSecond: true,
    infinitiveMarker: 'te',
    infinitive: /en$|^(?:zijn|doen|gaan|slaan|staan|zien)$/u,
    subjects: ['ik', 'jij', 'je', 'hij', 'zij', 'ze', 'het', 'wij', 'we', 'jullie', 'u'],
    auxiliaries: ['hebben', 'zijn', 'worden'],
    reflexive: {
      // The counted list had "ons=ik": "ons" is the reflexive of wij/we.
      pronouns: { zich: third(), me: person('1s', 'ik'), mij: person('1s', 'ik'), je: person('2s', 'je'), ons: person('1p', 'we') },
      dictionary: 'zich',
      name: (verb) => `zich ${verb}`,
      verbOf: () => null,
      apart: true,
      helping: ['hebben'],
      between: [],
    },
    not: ['niet'],
    verbLast: true,
    expressions: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
  },
  nb: {
    verbSecond: true,
    infinitiveMarker: 'å',
    infinitive: /[aeiouyæøå]$/u,
    subjects: ['jeg', 'du', 'han', 'hun', 'den', 'det', 'vi', 'dere', 'de'],
    auxiliaries: ['ha', 'være', 'bli'],
    reflexive: {
      pronouns: { seg: third(), meg: person('1s', 'jeg'), deg: person('2s', 'du'), oss: person('1p', 'vi'), dere: person('2p', 'dere') },
      dictionary: 'seg',
      name: (verb) => `${verb} seg`,
      verbOf: () => null,
      helping: ['ha'],
      between: [],
    },
    not: ['ikke'],
    expressions: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
  },
  sv: {
    verbSecond: true,
    infinitiveMarker: 'att',
    infinitive: /[aeiouyåäö]$/u,
    subjects: ['jag', 'du', 'han', 'hon', 'den', 'det', 'vi', 'ni', 'de'],
    auxiliaries: ['ha', 'vara', 'bli'],
    reflexive: {
      // The treebank marks none as reflexive, so the counted list was empty.
      // With the spoken spellings books also print ("mej", "dej", "sej"), as the separable-verb copy had them.
      pronouns: { sig: third(), sej: third(), mig: person('1s', 'jag'), mej: person('1s', 'jag'), dig: person('2s', 'du'), dej: person('2s', 'du'), oss: person('1p', 'vi'), er: person('2p', 'ni') },
      dictionary: 'sig',
      name: (verb) => `${verb} sig`,
      verbOf: () => null,
      helping: ['ha'],
      between: [],
    },
    not: ['inte', 'icke'],
    expressions: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
  },
  da: {
    verbSecond: true,
    infinitiveMarker: 'at',
    infinitive: /[aeiouyæøå]$/u,
    subjects: ['jeg', 'du', 'han', 'hun', 'den', 'det', 'vi', 'i', 'de'],
    auxiliaries: ['have', 'være', 'blive'],
    reflexive: {
      pronouns: { sig: third(), mig: person('1s', 'jeg'), dig: person('2s', 'du'), os: person('1p', 'vi'), jer: person('2p', 'i') },
      dictionary: 'sig',
      name: (verb) => `${verb} sig`,
      verbOf: () => null,
      helping: ['have'],
      between: [],
    },
    not: ['ikke'],
    expressions: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
  },
  ru: {
    infinitive: /(?:ть|ться|ти|тись|чь|чься)$/u,
    subjects: ['я', 'ты', 'он', 'она', 'оно', 'мы', 'вы', 'они'],
    auxiliaries: [],
    // "тем есть" is no то есть, "that is": only a verb's expression is found in another form (held-out Russian, 14 Dec).
    expressions: { anyFormOfFirstWord: true, onlyVerbsInAnyForm: true },
  },
  // "брав участь" is брати участь, "звернула увагу" звернути увагу.
  uk: {
    infinitive: /(?:ти|тися|тись)$/u,
    subjects: ['я', 'ти', 'він', 'вона', 'воно', 'ми', 'ви', 'вони'],
    auxiliaries: [],
    expressions: { anyFormOfFirstWord: true, onlyVerbsInAnyForm: true },
  },
  // "boi się" is listed as "bać się", and so is "się bał" (9 Dec).
  pl: {
    infinitive: /(?:ć|c)$/u,
    subjects: ['ja', 'ty', 'on', 'ona', 'ono', 'my', 'wy', 'oni', 'one'],
    auxiliaries: [],
    reflexive: {
      pronouns: { się: { persons: ['1s', '2s', '3s', '1p', '2p', '3p'] } },
      dictionary: 'się',
      name: (verb) => `${verb} się`,
      verbOf: () => null,
      helping: [],
      between: [],
    },
    allForms: true,
    expressions: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
  },
};

/**
 * Languages with expression matching only, and no verb facts yet: a Finnish or Turkish verb's dictionary form ends
 * like many nouns, so phrase lookup must not turn words into "verbs" by their ending (PR 918, held-out checks 14 Dec).
 */
const MATCHING_ONLY: Readonly<Record<string, ExpressionMatching>> = {
  fi: { anyFormOfFirstWord: true },
  tr: { anyFormOfFirstWord: true },
  en: {
    // "took place" is take place, "gave up" give up.
    anyFormOfFirstWord: true,
    onlyVerbsInAnyForm: true,
    noVerbAfter: [
      ...['the', 'a', 'an', 'my', 'your', 'his', 'its', 'our', 'their', 'this', 'these', 'those', 'every', 'each', 'another', 'some', 'any'],
      ...['of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'about', 'into', 'over', 'under', 'through', 'without', 'upon'],
    ],
  },
};


/** The verb facts of a language (its primary subtag), or null for one with none written. */
export function verbFacts(language: string): VerbFacts | null {
  return FACTS[primaryLanguage(language)] ?? null;
}

/** How a language's expressions are matched: from its verb facts, or the matching-only languages. */
export function expressionMatching(language: string): ExpressionMatching {
  return verbFacts(language)?.expressions ?? MATCHING_ONLY[primaryLanguage(language)] ?? {};
}

/**
 * The reflexive pronouns as the grammar lists write them (src/text/grammar/<lang>.txt): the dictionary's first, then
 * each other with its subject, "meg=jeg". Null for a language without reflexive facts.
 */
export function reflexiveListLine(language: string): string[] | null {
  const reflexive = verbFacts(language)?.reflexive;
  if (!reflexive) return null;
  const entries = Object.entries(reflexive.pronouns).filter(([, pronoun]) => !pronoun.pairedOnly);
  const sorted = [...entries.filter(([word]) => word === reflexive.dictionary), ...entries.filter(([word]) => word !== reflexive.dictionary)];
  return sorted.map(([word, pronoun]) => (pronoun.subject ? `${word}=${pronoun.subject}` : word));
}
