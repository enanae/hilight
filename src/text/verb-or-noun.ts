/**
 * Whether a word that can be a verb and something else is the verb in its sentence, read off the words on both sides of
 * it, for the languages whose words no analyser classes. classFromWordBefore (degree-words.ts) reads the word before
 * alone, and is asked first; these rules answer where it says nothing.
 *
 * Danish "mulighed for at arbejde" showed arbejde as "work, job", "Udstillingen varer til" varer as "product", Swedish
 * "Ligg inte kvar" ligg as a noun, and Dutch "deze onderzoeken" (these studies) the verb "to investigate" (26 Dec 2026).
 *
 * Each rule was counted on whole Universal Dependencies treebanks, over the words the dictionary lists as a verb and as
 * something else, and kept where it is right at least 9 times in 10, most of them 19 in 20. The counts stand beside the rules.
 */
import { grammarLists, type GrammarLists } from './grammar-lists';
import { primaryLanguage } from './word-key';

const VERB = 'verb';
const NOUN = 'noun';
/** Any class but a verb's (sense-fit.ts): the word keeps the order its other senses have, so that a number stays one. */
export const ANY_BUT_VERB = 'any but verb';
/** "Him, it" where the same word is also "the": Italian lo. */
export const OBJECT_PRONOUN = 'pronoun, not article';

/** A word and what stands beside it in its sentence, all but `printed` in small letters. */
interface Place {
  word: string;
  printed: string;
  /** The word right before; undefined at the start of a clause. */
  last?: string;
  /** That word as printed. */
  lastPrinted?: string;
  /** The word before that one; undefined where a clause starts between them. */
  earlier?: string;
  startsSentence: boolean;
  /** Whether the sentence ends in a question mark. */
  asks: boolean;
  /** Whether a hyphen joins the word to the one before it: "esticando-[se]". */
  joinedToLast: boolean;
  /** The pronoun a hyphen joins to the word: moi in "Écoute-moi". */
  joined?: string;
  /** The word right after; undefined at the end of a clause. */
  next?: string;
  nextPrinted?: string;
  /** Whether the clause ends after the word: a comma or a full stop follows, or nothing. */
  endsClause: boolean;
  /** The words after it, as printed, as far as the clause goes. */
  restOfClause: string;
  lists: GrammarLists;
}

type Rule = readonly [holds: (place: Place) => boolean, wordClass: string];

const words = (text: string): ReadonlySet<string> => new Set(text.split(' '));
const NO_WORDS: ReadonlySet<string> = new Set();
const isIn = (set: ReadonlySet<string>, word: string | undefined): boolean => word !== undefined && set.has(word);
const ends = (ending: RegExp, word: string | undefined): boolean => word !== undefined && ending.test(word);

/** Words of the preposition lists that also open a clause ("som [lever] i vandet", which lives in the water). */
const ALSO_OPENS_CLAUSE = words('som end enn än før för inden innan');
const afterPreposition = ({ last, lists }: Place): boolean => last !== undefined && lists.has('prepositions', last) && !ALSO_OPENS_CLAUSE.has(last);
const isGrammarWord = (word: string | undefined, lists: GrammarLists): boolean => word !== undefined && lists.has('grammar', word);

/** A capital inside a sentence, after a word without one: a noun or part of a name ("el Estado", "lo Stato"), never a verb: 1,226 of 1,228 in the Romance languages. */
const hasCapitalInside = ({ printed, lastPrinted }: Place): boolean => /^\p{Lu}\p{Ll}/u.test(printed) && /^\p{Ll}/u.test(lastPrinted ?? '');
const CAPITAL_INSIDE: Rule = [hasCapitalInside, ANY_BUT_VERB];

/** What the rules of Danish, Norwegian and Swedish need to know of each language. */
interface Nordic {
  infinitiveMarker: string;
  /** How an infinitive ends, where the marker is also the word "that". */
  infinitive: RegExp;
  /** The endings of a noun with "the" in it that no verb has. */
  definiteNoun: RegExp;
  /** The endings of any noun with "the" in it. */
  anyDefiniteNoun: RegExp;
  subjects: ReadonlySet<string>;
  reflexives: ReadonlySet<string>;
  /** "Not", "never", and the words for "a" and "the". */
  opensObject: ReadonlySet<string>;
  /** Adjectives that stand before an article ("hele det nationale kompromis"), and "how", "every", whose noun a clause follows. */
  neverVerb: ReadonlySet<string>;
  beforeNounWithClause: ReadonlySet<string>;
  /** "To have", "to be" and "to become", and how a participle after them ends that is also a noun ("har [leget]"). */
  helpingVerbs: ReadonlySet<string>;
  participle: RegExp;
  /** "My", "all", "three": a noun follows. */
  beforeNoun: ReadonlySet<string>;
  /** "Is", "had", "can", "should": what the subject that opens a sentence stands before. */
  afterSubject: ReadonlySet<string>;
}

const NONE: ReadonlySet<string> = new Set();
/** How a noun with "the" in it ends where a participle ends the same way: møtet, spillet. */
const NEUTER_WITH_THE = /.{3}et$/u;
const PRESENT = /[aeiouyæøåäö]r$/u;
const PRESENT_OR_PAST = /(?:[aeiouyæøåäö]r|[td]e)$/u;

function nordicRules(of: Nordic): readonly Rule[] {
  return [
    CAPITAL_INSIDE,
    // "Egner sig", "har vänt sig": 584 of 588.
    [({ next }) => isIn(of.reflexives, next), VERB],
    // "Har [leget]", "ble [skadet]", Swedish "har [ökat]": 622 of 666.
    [({ last, word }) => isIn(of.helpingVerbs, last) && of.participle.test(word), VERB],
    // "[Ønsker] at afvikle", "[visar] att": 212 of 216.
    [({ word, next }) => next === of.infinitiveMarker && PRESENT.test(word) && !/^(?:i)?går$/u.test(word), VERB],
    // "For at arbejde": 1,229 of 1,235. Norwegian å is read by classFromWordBefore already.
    [({ last, word }) => last === of.infinitiveMarker && of.infinitive.test(word), VERB],
    // "Etter møtet": 2,633 of 2,666.
    [afterPreposition, ANY_BUT_VERB],
    // "Hans [løfte]", "fem [mål]": 329 of 338.
    [({ last }) => isIn(of.beforeNoun, last), ANY_BUT_VERB],
    // "Stemmene", "resorna", Norwegian "rammen": 144 of 145.
    [({ word }) => of.definiteNoun.test(word), ANY_BUT_VERB],
    [({ word }) => of.neverVerb.has(word), ANY_BUT_VERB],
    // "[Møtet] var langt", "[Livet] kan være": the subject of the sentence. Norwegian 35 of 35; Danish 11, and two
    // participles that the dictionary has no noun for, so that they stay the verb ("[Trøstet] er man").
    [({ startsSentence, word, next }) => startsSentence && NEUTER_WITH_THE.test(word) && isIn(of.afterSubject, next), ANY_BUT_VERB],
    // "Nu [ved] jeg": 496 of 507.
    [({ last, next }) => isIn(of.subjects, next) && !isIn(of.beforeNounWithClause, last), VERB],
    // "Hvad han [siger]", where the pronoun does not follow a verb of its own: 406 of 413.
    [({ last, earlier, lists, word }) => isIn(of.subjects, last) && isGrammarWord(earlier, lists) && PRESENT_OR_PAST.test(word), VERB],
    // "Udstillingen [varer]", "Familien [kontakter] legen": 564 of 573.
    [({ last, lists, word }) => ends(of.anyDefiniteNoun, last) && !isGrammarWord(last, lists) && PRESENT.test(word), VERB],
    // "[Hold] det", "[Ligg] inte kvar", "Hun [åbner] en dør": 959 of 1,002.
    [({ next, last }) => isIn(of.opensObject, next) && !isIn(of.beforeNounWithClause, last), VERB],
  ];
}

const DANISH = nordicRules({
  infinitiveMarker: 'at',
  infinitive: /^(?!.+(?:.erne|ene|.{3}ede)$).*es?$|^få$/u,
  definiteNoun: /.{3}erne$/u,
  anyDefiniteNoun: /.{3}(?:en|et|erne|ene)$/u,
  subjects: words('jeg du han hun vi man'),
  reflexives: words('sig mig dig os'),
  opensObject: words('en et den det de ikke aldrig'),
  neverVerb: words('hel hele helt klar klart blot træt slet del'),
  beforeNounWithClause: words('hvor hver hvert enhver ethvert første sidste eneste al alt den det de alle mange flere nogle min mit mine din dit dine sin sit sine vores hans hendes deres anden andet andre'),
  helpingVerbs: words('har havde have haft er var blev bliver blive blevet være været'),
  participle: /.{3}et$/u,
  beforeNoun: words('min mit mine din dit dine sin sit sine vores hans hendes deres alle mange flere to tre fire fem seks syv otte ni ti'),
  afterSubject: words('er var har havde blev bliver kan kunne skal skulle vil ville må måtte'),
});

const NORWEGIAN = nordicRules({
  infinitiveMarker: 'å',
  infinitive: /./u,
  definiteNoun: /.{2}(?:en|ene)$/u,
  anyDefiniteNoun: /.{3}(?:en|et|ene)$/u,
  subjects: words('jeg du han hun vi man eg ho dei'),
  reflexives: words('seg meg deg oss'),
  opensObject: words('en et ei den det de ikke aldri ein eit ikkje'),
  neverVerb: words('hel hele helt klar klart'),
  beforeNounWithClause: words('hvor hver hvert enhver ethvert første siste eneste all alt den det de alle mange flere noen min mitt mine din ditt dine sin sitt sine vår vårt våre hans hennes deres annen annet andre'),
  helpingVerbs: words('har hadde ha hatt er var ble blir bli blitt være vært'),
  participle: /et$/u,
  beforeNoun: words('mitt mine ditt dine sitt sine vårt'),
  afterSubject: words('er var har hadde ble blir kan kunne skal skulle vil ville må måtte'),
});

const SWEDISH = nordicRules({
  infinitiveMarker: 'att',
  infinitive: /^(?!andra$).*[aå]$/u,
  definiteNoun: /.{2}(?:orna|arna|erna|en)$/u,
  anyDefiniteNoun: /.{3}(?:en|et|erna|arna|orna|an)$/u,
  subjects: words('jag du han hon vi man ni'),
  reflexives: words('sig mig dig oss'),
  opensObject: words('en ett den det de inte aldrig'),
  neverVerb: words('hel hela helt klar klart andra vart bort nära'),
  beforeNounWithClause: words('hur varje varenda första sista enda all allt den det de vilken alla många flera några min mitt mina din ditt dina sin sitt sina vår vårt våra hans hennes deras annan annat andra'),
  helpingVerbs: words('har hade ha haft är var blev blir bli blivit vara varit'),
  participle: /(?<!^gif)t$/u,
  beforeNoun: words('min mitt mina din ditt dina sin sitt sina vår vårt våra hans hennes deras alla många flera två tre fyra fem sex sju åtta nio tio'),
  // Hardly any Swedish noun with "the" in it is spelt as a participle.
  afterSubject: NONE,
});

const DUTCH_BEFORE_NOUN = words('andere beide elke iedere hun mijn onze ons uw jouw veel vele twee drie vier vijf zes zeven acht negen tien geen haar alle enkele deze');
/** "Er nooit over [gedacht]", "deze [moordende] tocht". */
const DUTCH_PARTICIPLE = /^(?:ge|be|ver|ont).*[td]$|ende?$/u;
/** Nouns spelled like an infinitive that are the noun after "the". */
const DUTCH_NOUNS_IN_EN = words('leven vertrouwen vermogen eten wezen verleden optreden');
const DUTCH: readonly Rule[] = [
  // "Het is [laat]", "hoe [laat]", "te [laat]".
  [({ last, word }) => word === 'laat' && isIn(words('is was te hoe zo heel erg'), last), 'adjective'],
  CAPITAL_INSIDE,
  // "Deze [onderzoeken]", "twaalf [sprongen]": 635 of 648.
  [({ last, word }) => isIn(DUTCH_BEFORE_NOUN, last) && !DUTCH_PARTICIPLE.test(word), ANY_BUT_VERB],
  // "In het [leven]", not "voor het [laden]" (for loading).
  [({ last, word }) => last === 'het' && DUTCH_NOUNS_IN_EN.has(word), ANY_BUT_VERB],
  // "Op [grond]": 632 of 661. Not a word in -n: "van [werken]" is the verb.
  [(place) => afterPreposition(place) && !place.word.endsWith('n') && !DUTCH_PARTICIPLE.test(place.word), ANY_BUT_VERB],
  // "Dan [loop] je": 172 of 176.
  [({ last, next }) => isIn(words('ik jij je hij we wij ze men u'), next) && !isIn(words('hoe welke welk wat elke hele'), last), VERB],
  // "[Vraag] het de minister": 68 of 69.
  [({ word, last, next }) => last === undefined && isIn(words('de het een niet nooit zich me'), next) && !isIn(words('ruim heel getuige sterk beslist'), word), VERB],
];

/** "Das [Hamburger] Blatt": the adjective of a town, which has a capital too. */
const isOfATown = ({ word, nextPrinted }: Place): boolean => word.endsWith('er') && /^\p{Lu}/u.test(nextPrinted ?? '');
/** A German noun is told by its capital: "das [Unternehmen]" is "the company", not "to undertake": 1,476 of 1,479. */
const GERMAN: readonly Rule[] = [[(place) => place.last !== undefined && /^\p{Lu}\p{Ll}/u.test(place.printed) && !isOfATown(place), NOUN]];

/** What the rules of Spanish, French, Italian and Portuguese need to know of each language. */
interface Romance {
  /** Words that open an object and can be no preposition. */
  articles: ReadonlySet<string>;
  /** Forms that are a verb after a preposition ("sin hacer", "en battant"). */
  verbAfterPreposition: RegExp;
  /** Prepositions that are also "as" or "since", before a verb's clause ("desde hace"). */
  notPrepositions: ReadonlySet<string>;
  /** Words that no article makes a verb: plurals, participles, "if" and "according to". */
  notBeforeArticle: RegExp;
  /** Whether an article after the word tells the verb inside a clause too, not only at its start. */
  insideClause: boolean;
  /** "My", "this": like an article after a verb, at the start of a clause. */
  beforeNoun: ReadonlySet<string>;
  /** "And", "that", "when": an article after the word tells the verb behind these too. */
  conjunctions?: ReadonlySet<string>;
  /** Where a preposition after the first word of a sentence tells a verb ("[Miro] por la ventana"): the first words that are none. */
  noVerbBeforePreposition?: ReadonlySet<string>;
}

/** Pronouns that a hyphen joins only to a verb: "[Écoute]-moi", "[Lave]-toi", "[Conta]-me tudo". */
const JOINED_PRONOUN = words('moi toi le la les nous vous lui leur tu il elle on ils elles je ce t me te se lhe lhes nos vos o a os as lo los las');

function romanceRules(of: Romance): readonly Rule[] {
  return [
    [({ joined }) => isIn(JOINED_PRONOUN, joined), VERB],
    CAPITAL_INSIDE,
    // "De [sangre]", "na [cozinha]", "un sistema di [leggi]": 5,695 of 5,727.
    [
      ({ last, word, lists }) =>
        last !== undefined && (lists.has('prepositions', last) || lists.joined(last) !== undefined) && !of.notPrepositions.has(last) && !of.verbAfterPreposition.test(word),
      ANY_BUT_VERB,
    ],
    // "[Cuenta] los días", "Cet article [présente] le parcours": 1,108 of 1,159.
    [
      ({ last, next, word, lists }) =>
        isIn(of.articles, next) && !of.notBeforeArticle.test(word) && (last === undefined || isIn(of.conjunctions ?? NONE, last) || (of.insideClause && !lists.has('prepositions', last) && !lists.has('articles', last) && !of.beforeNoun.has(last))),
      VERB,
    ],
    // "[Cierro] mi libro", "[Canta] su repertorio": 11 of 11.
    [({ last, next, word }) => last === undefined && isIn(of.beforeNoun, next) && !of.notBeforeArticle.test(word), VERB],
    // Spanish "[Miro] por la ventana", "[Nacido] en Alcalá": 86 of 91.
    [
      ({ startsSentence, next, word, lists }) =>
        startsSentence && of.noVerbBeforePreposition !== undefined && !of.noVerbBeforePreposition.has(word) && next !== undefined && next !== 'de' && lists.has('prepositions', next),
      VERB,
    ],
  ];
}

const SPANISH = romanceRules({
  articles: words('el los un una las'),
  verbAfterPreposition: /[aeií]r(?:se|l[aeo]s?|me|te|nos)?$|^hace$/u,
  notPrepositions: words('como'),
  notBeforeArticle: /s$|[aií]d[oa]$|^(?:resultado|falta|falso|duro|tope|sentencia|detalle|reciente|completo|así|salvo|tarde|justo|parte|además|junto)$/u,
  insideClause: true,
  beforeNoun: words('mi mis tu tus su sus este esta ese esa aquel aquella primer primera cualquier'),
  noVerbBeforePreposition: words('junto presente frecuente aumento así además'),
});
const FRENCH = romanceRules({
  articles: words("le la les un une l'"),
  verbAfterPreposition: /(?:er|ir|re|oir|ant)$/u,
  notPrepositions: words('en comme'),
  notBeforeArticle: /(?:s|ant|é|ée)$|^(?:part|soir|fait|point|issu|parfait|valide|doute|député|date)$/u,
  insideClause: true,
  beforeNoun: words('mon ma mes ton ta tes son sa ses notre votre leur ce cet cette ces'),
});
const ITALIAN_AFTER_HOW_MUCH = words('costa costano dura pesa vale manca resta');
const ITALIAN: readonly Rule[] = [
  // "Dove [abiti]?", "Quanto [costa]?"
  [({ last, word }) => isIn(ITALIAN_OBJECT, last) && isIn(FIRST_PERSON.it ?? NO_WORDS, word), VERB],
  [({ last, word }) => last === 'dove' || (last === 'quanto' && ITALIAN_AFTER_HOW_MUCH.has(word)), VERB],
  ...romanceRules({
    articles: words("il lo i gli un uno una l'"),
    verbAfterPreposition: /[aei]r(?:e|si|l[aeio]|n?e|mi|ti|ci|vi)?$/u,
    notPrepositions: words('come'),
    notBeforeArticle: /[ts][oaie]$/u,
    insideClause: false,
    beforeNoun: words('questo questa quel quella mio mia suo sua tuo tua'),
    conjunctions: words('e ed ma che quando se perché mentre poi'),
  }),
];
const PORTUGUESE = romanceRules({
  articles: words('o os um uma as'),
  verbAfterPreposition: /[aeioô]r(?:-|em$|es$|$)|^(?:tê|vê|dá)/u,
  notPrepositions: words('como nos'),
  notBeforeArticle: /s$|[aií]d[oa]$|^(?:caso|forma|tarde|risco|parte|coluna|vivo|exposto|sujeito|previsto|alheio|vida)$/u,
  insideClause: true,
  beforeNoun: words('meu minha seu sua este esta esse essa'),
});

/** Turkish commands that are spelled like a noun or an adjective: aç "open", hungry; kur "set up", exchange rate; koy "put", bay; ara "look for", break. */
const TURKISH_COMMANDS = words('aç kur koy ara özetle işaretle');
/** How a definite object ends ("listemi [aç]", "kapıyı [aç]"), but not the -lı, -cı and -dı of adjectives and verbs. */
const TURKISH_OBJECT = /[aeıioöuü][myn][ıiuü]$|[^lcçdt][ıiuü]$/u;
/** Commands that need no object: "Yemeğini [ye]", "Su [iç]", "Beni [duy]". */
const TURKISH_COMMANDS_ALONE = words('ye iç duy ayırt');
/** Commands after the place they go to: "Masaya [koy]", "Arabaya [bin]", "Aşağı [in]". */
const TURKISH_COMMANDS_TO_A_PLACE = words('koy bin in dokun');
const TURKISH_TO_A_PLACE = /.[ae]$|^(?:aşağı|yukarı)$/u;
/** The nouns et is most often "do" after ("devam [et]"); elsewhere it is "meat". */
const TURKISH_BEFORE_DO = words(
  'acele kabul devam hareket dikkat takip yardım iddia elde arz davet söz ilan belli ikram tavsiye rahatsız fark rica ziyaret tekrar dans itiraf işaret tarif idare tespit terk hizmet merak sevk muayene temin rahat müracaat muhafaza feda takdir ilave tercih teklif alay yok şikâyet şikayet park ihmal kontrol tamir isyan icat itiraz eşlik hitap teslim istifa göç dua telefon takdim tahmin ispat arzu cesaret teşvik tayin ifade tasvir talep iptal haberdar ayırt organize rezerve kayıt not test mesaj',
);
/** A time that has passed: "geçen yıl", "geçen haftaki", "geçen cuma". */
const TURKISH_TIME = /^(?:yıl|sene|hafta|ay(?:$|[ıkdl])|gün(?!eş)|sezon|sefer|kez|kere|defa|kış|yaz(?!ı)|bahar|gece|akşam|dönem|ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık|pazar|salı|çarşamba|perşembe|cuma)/u;
const TURKISH: readonly Rule[] = [
  [({ word, last }) => word === 'et' && isIn(TURKISH_BEFORE_DO, last), VERB],
  [({ word, last, next }) => next === undefined && TURKISH_COMMANDS.has(word) && last !== 'gibi' && ends(TURKISH_OBJECT, last), VERB],
  [({ word, last, next }) => next === undefined && last !== undefined && TURKISH_COMMANDS_ALONE.has(word) && last !== 've', VERB],
  [({ word, last, next }) => next === undefined && TURKISH_COMMANDS_TO_A_PLACE.has(word) && ends(TURKISH_TO_A_PLACE, last), VERB],
  // "Beni sonra [ara]", call me later.
  [({ word, last, next }) => next === undefined && word === 'ara' && isIn(words('sonra şimdi yarın hemen tekrar'), last), VERB],
  // "[Yaz] tatilinde", in the summer holidays; elsewhere at the start of a sentence it is "write!".
  [({ word, next }) => word === 'yaz' && ends(/^(?:tatil|ay|gün|mevsim|gece|sıca|okul|saat)/u, next), NOUN],
  // "[Yemekten] sonra", after the meal.
  [({ word }) => /^yemekte|^yemeğ|^yemekler/u.test(word), NOUN],
  // "[Yemek] çok güzeldi", the food was very good; "[yemek] istiyorum", I want to eat.
  [({ word, next }) => word === 'yemek' && isIn(words('çok hazır nasıl güzel iyi soğuk nerede ne var'), next), NOUN],
  // "Saat yedi için alarm [kur]".
  [({ word, last, next }) => next === undefined && word === 'kur' && last !== undefined && last !== 'bir', VERB],
];

/** Indonesian verbs in -kan ("[pesankan] tiket", order a ticket), not the nouns whose own k stands before -an. */
const INDONESIAN: readonly Rule[] = [
  [({ word }) => /^(?!me|pe(?!san)|ke|pasukan|gerakan|masakan|tindakan|majikan|kutukan|julukan|rujukan|masukan|signifikan).{3,}kan$/u.test(word), VERB],
];

/**
 * Commands that are spelled like a noun or an adjective ("[Spil] noget musik", play some music; "[Imposta] la sveglia"), read
 * off the first words of 2,500 requests to a phone in each language (MASSIVE, 26 Dec 2026). At the start of a sentence
 * they are the verb, unless a word follows that a noun or an adjective has after it ("Spil er sjove", "Svar og spørgsmål").
 * In the treebanks, where commands are rare, right 129 of 143 times.
 */
const COMMANDS: Readonly<Record<string, ReadonlySet<string>>> = {
  da: words('spil sæt slet fjern start sluk tjek vis lad skift tweet lav skru gem post put øg ring marker svar spol ryd list opret hjælp køb stop hør kald læg byg føl luk drik bær kast løb lev hold tag'),
  nb: words('spill legg slett sett fjern start sjekk lag vis svar post søk opprett hopp hjelp ring list stopp kjøp hør kall bygg føl lukk drikk bær kast vent stå løp snakk'),
  sv: words('öppna ring sätt ställ tweeta schemalägg tysta hjälp låt försök känn håll köp spring ligg lev tag'),
  nl: words('voeg open stuur start check post zoek bestel schakel begin antwoord toon sla boek plan speel zet stel laat noem werk hoor bel bouw drink koop vang klink lach stap loop rij luister ren'),
  de: words('spiel spiele buche starte schreibe stelle stell schalte sage warte lauf reich twittere lösche füge plane suche zeige frage antworte'),
  fi: words('lisää lue luo peru toista varaa tilaa mykistä'),
  es: words('tira haz borra cuenta llama toca marca busca programa'),
  fr: words('recherche commande programme réserve liste note marque montre mets'),
  it: words('imposta leggi fissa attiva cerca chiama conferma modifica cambia taglia'),
  pl: words('ustaw'),
  ar: words('شغل قول قولي'),
  pt: words('volta liga procura reserva marca conta toca toque compra lista'),
};
/** What a noun or an adjective has after it, where a command would have its object: "Spil er sjove", "Svar og spørgsmål". */
const NOT_AFTER_COMMAND: Readonly<Record<string, ReadonlySet<string>>> = {
  da: words('er var har kan vil skal bliver blev og eller af som ikke i'),
  nb: words('er var har kan vil skal blir ble og eller av som ikke'),
  sv: words('är var har hade kan ska kommer blir blev och eller av som'),
  nl: words('is was heeft kan en of van die vorig jaren volgend'),
  de: words('ist war hat kann und oder der von'),
  fi: words('ja on oli tai joka'),
  es: words('es era ha fue y o de del que'),
  fr: words('est était a et ou de du des qui que'),
  it: words('è era ha e o di della dello dei che'),
  pt: words('é era foi e ou de do da dos que'),
};
const isCommand = (language: string, { startsSentence, word, next }: Place): boolean =>
  startsSentence && isIn(COMMANDS[language] ?? NO_WORDS, word) && next !== undefined && !isIn(NOT_AFTER_COMMAND[language] ?? NO_WORDS, next);

/**
 * "I" and "you" in the languages that leave the word for them out: "[Abito] a Roma" (I live in Rome) showed "garment",
 * "[Trabajo] en casa" "work, job" (26 Dec 2026). At the start of a sentence, or after "not", unless a word follows
 * that a noun has after it ("Trabajo de campo"). "You" only in a question: "[Parti] domani?", but "Parti comuni".
 */
const FIRST_PERSON: Readonly<Record<string, ReadonlySet<string>>> = {
  es: words('trabajo lloro vivo juego canto camino cuento cocino uso paso beso odio sueño saco recibo pago cambio baño viajo estudio dibujo regalo abrazo gasto deseo intento apoyo bailo entro espero'),
  it: words('canto cerco leggo cammino lavoro studio gioco ascolto odio bacio abito vivo parto torno resto aspetto nuoto porto aiuto cambio sogno ballo disegno ricordo cucino guido fumo viaggio riposo suono volo salto taglio'),
  pt: words('canto fico toco caminho trabalho estudo jogo olho beijo vivo parto encontro choro conto corro sonho gosto uso passo pinto desenho preciso espero começo gasto desejo'),
};
const SECOND_PERSON: Readonly<Record<string, ReadonlySet<string>>> = {
  es: words('cuentas compras cocinas sales pasas ayudas juegas trabajas'),
  it: words('canti giochi odi baci abiti parti resti aspetti conti nuoti sogni ricordi viaggi lavori studi balli cammini'),
  pt: words('voltas compras partes contas procuras ajudas trabalhas jogas gostas moras precisas'),
};
/** What a noun at the start of a sentence has after it: "Lavoro di gruppo", "Juego y diversión". */
const AFTER_NOUN: Readonly<Record<string, ReadonlySet<string>>> = {
  es: words('y o u de del es era fue entre contra'),
  it: words('e ed o di del dello della dei degli delle è era fu tra fra'),
  pt: words('e ou de do da dos das é era foi entre contra'),
};
/** Portuguese "I like" and "I need", which have de after them: "Gosto de ti." */
const VERB_BEFORE_DE = words('gosto preciso gostas precisas');
const NOT = words('no non não nunca mai');
/** "Ti [aiuto]", I help you: after mi, ti and vi the same words are "I" too. */
const ITALIAN_OBJECT = words('mi ti vi');
const isUnsaidSubject = (language: string) => (place: Place): boolean =>
  (place.startsSentence || isIn(NOT, place.last)) &&
  place.next !== undefined &&
  (!isIn(AFTER_NOUN[language] ?? NO_WORDS, place.next) || (place.next === 'de' && VERB_BEFORE_DE.has(place.word))) &&
  (isIn(FIRST_PERSON[language] ?? NO_WORDS, place.word) || (place.asks && isIn(SECOND_PERSON[language] ?? NO_WORDS, place.word)));

/** What follows सो "sleep" ("बच्चा [सो] रहा है") and never सो "so". */
const HINDI_AFTER_SLEEP = words('रहा रही रहे जा जाओ जाइए जाना जाता जाती जाते गया गयी गई गए गये सका सकता सकती सकते');
const HINDI_WANT = words('चाहता चाहती चाहते चाहिए');
const HINDI_MUST = words('मुझे हमें तुम्हें उसे उन्हें आपको तुझे');
/** To sleep and to eat, which are also "gold" and "food". */
const HINDI_SLEEP_OR_EAT = words('सोना खाना');
/** What follows कर "to do": "कर रहा", "कर सकते", "कर दिया", "कर लो", "कर चुके". */
const HINDI_AFTER_DO = /^(?:रह|सक|द[ीेो]|दि|ल[ीेो]|लि|पा|चुक)/u;
/** Hindi "[सोना] चाहता हूँ", want to sleep, and "मुझे [सोना] है"; elsewhere सोना is "gold". */
const HINDI: readonly Rule[] = [
  // "बच्चे [खेल] रहे हैं", the children are playing.
  [({ next }) => isIn(words('रहा रही रहे'), next), VERB],
  [({ word, next }) => HINDI_SLEEP_OR_EAT.has(word) && isIn(HINDI_WANT, next), VERB],
  // "मैं फ़ोन [भूल] गया", I forgot my phone; elsewhere it is "mistake".
  [({ word, next }) => word === 'भूल' && ends(/^(?:ग[यईए]|जा)/u, next), VERB],
  [({ word, last, next }) => HINDI_SLEEP_OR_EAT.has(word) && isIn(HINDI_MUST, last) && next === 'है', VERB],
  // "चाय में [चीनी] डालो", put sugar in the tea; elsewhere it is "Chinese".
  [({ word, last, next }) => word === 'चीनी' && (isIn(words('डालो डालना डालें डाली नहीं मत चाहिए कम मिलाओ मिलाएँ'), next) || isIn(words('कम थोड़ी ज़्यादा ज्यादा चम्मच बिना और'), last)), NOUN],
  // "मेरी बस [छूट] गई", I missed my bus; elsewhere it is "discount".
  [({ word, next }) => word === 'छूट' && isIn(words('गई गयी गया गए जाती जाएगी जाता'), next), VERB],
  [({ word, next }) => word === 'सोने' && isIn(words('दो जा जाओ चला चली चलो'), next), VERB],
];
/** What follows a verb and no noun: "is", "was", "went" and the end of a clause. */
const HINDI_AFTER_A_VERB = words('गई गयी गईं गयीं है हैं थी थीं जा जाती जाएगी जाए जानी और कि');
const HINDI_AFTER_BUS = words('से में पर का की के को आई आएगी आती जाती चल चली रुकी छूट स्टॉप अड्डा अड्डे चालक');
const HINDI_BEFORE_BUS = words('मेरी हमारी अगली पहली आखिरी स्कूल यह वह');

/** "Se on [tosi]", it is true; "[tosi] hyvä", very good. */
const FINNISH: readonly Rule[] = [[({ word, next }) => word === 'tosi' && next === undefined, 'adjective']];

const RULES: Readonly<Record<string, readonly Rule[]>> = {
  fi: FINNISH,
  da: DANISH,
  nb: NORWEGIAN,
  nn: NORWEGIAN,
  no: NORWEGIAN,
  sv: SWEDISH,
  nl: DUTCH,
  de: GERMAN,
  es: SPANISH,
  fr: FRENCH,
  it: ITALIAN,
  pt: PORTUGUESE,
  tr: TURKISH,
  id: INDONESIAN,
  hi: HINDI,
};

/** Before "few": "nogle få", "svært få"; elsewhere få is "to get" (right for Danish 142 of 148, Norwegian 427 of 454, Swedish 209 of 216). */
const BEFORE_FEW = words('nogle noen några meget mycket svært ganske kun bare så om på er for af av de med end hvor efter etter rundt veldig ytterst relativt forholdsvis derfor');
const FEW_OR_GET: readonly Rule[] = [
  // "[Få] mig hjem", "[Få] den væk".
  [({ last, next }) => last === undefined && isIn(words('mig meg oss os ham henne dem den det'), next), VERB],
  [({ last }) => last === undefined || BEFORE_FEW.has(last), 'adjective'],
  [() => true, VERB],
];
/** Swedish "måste de [få]": de is the subject there. */
const SWEDISH_FEW_OR_GET: readonly Rule[] = [[({ last }) => last === 'de', VERB], ...FEW_OR_GET];
const OPENS_CLAUSE = words('som der hvad hva da når hvis at fordi mens');
/** Danish and Norwegian så "saw" and Danish ved "know": after the subject of a clause; elsewhere "so" and "by". */
const AFTER_SUBJECT: readonly Rule[] = [
  [({ last, earlier, lists }) => isIn(words('jeg du han hun vi man'), last) && (earlier === undefined || OPENS_CLAUSE.has(earlier) || lists.has('conjunctions', earlier)), VERB],
];
/** Danish "[ved] ikke", "[ved] godt": "know" 8 of 8. */
const DANISH_KNOW_OR_BY: readonly Rule[] = [...AFTER_SUBJECT, [({ next }) => isIn(words('ikke jeg ingenting'), next), VERB]];
const NOUN_AFTER_ARTICLE: readonly Rule[] = [[({ last, lists }) => last !== undefined && (lists.has('articles', last) || lists.joined(last) !== undefined), NOUN]];

/** The words before Dutch zijn as "to be, are" where an ordinary word follows ("we zijn blij"). */
const DUTCH_BEFORE_ARE = words('te er we wij ze zij jullie wat wie het dit zou zouden zal zullen kan kunnen moet moeten mag mogen niet nodig deze beide allen beiden toch daardoor daarom');
/** Grammar words that may follow "his" ("zijn eigen huis"). */
const DUTCH_AFTER_HIS = words('eigen eerste tweede laatste grote nieuwe hele twee drie beide');
/** The end of a plural ("de mensen [zijn] benauwd") and of a year, and a participle ("[zijn] verkocht"). */
const DUTCH_PLURAL = /(?:en|s)$/u;
const DUTCH_PAST_PARTICIPLE = /^(?:ge|be|ver|ont|her).*(?:[td]|en)$|.ge.*(?:[td]|en)$/u;
const isPluralSubject = (place: Place): boolean => ends(DUTCH_PLURAL, place.last) && !isGrammarWord(place.last, place.lists) && !afterPreposition(place);
/** After "were" in a question: "Var du där?" */
const SWEDISH_SUBJECT_OR_ARTICLE = words('jag du han hon den det vi ni de dom man en ett min mitt din ditt hans hennes deras alla någon något ingen inget inte detta denna dessa');
const DANISH_BEFORE_A_GARDEN = words('en min din sin vores hans hendes deres');

/**
 * Danish at and Swedish att are "to" before an infinitive or a word that stands between ("lide [at] læse", "[at] ikke
 * gå"), elsewhere "that". Every one was shown as "that" until 27 Dec 2026, though more than half are "to". Right now in
 * the parts of the UD treebanks the shapes were not chosen on: Danish 444 of 454 (195 before), Swedish 1,141 of 1,190
 * (491 before).
 */
const toBefore = (infinitive: RegExp, neverInfinitive: ReadonlySet<string>): readonly Rule[] => [
  [({ next, nextPrinted = '' }) => ends(infinitive, next) && !isIn(neverInfinitive, next) && !/^\p{Lu}/u.test(nextPrinted), 'particle'],
];
const DANISH_TO_OR_THAT = toBefore(
  /(?<!.(?:ern|.{3}ed|en))es?$|^(?:fjerne|mene|tjene|fortjene|forene)$|(?:gå|stå|slå|nå|få|bo|tro|se|spå|omgås)$|^(?:dø|do|gro|ro|sy|ty|fly|ta'|ikke|også|altid|bedre|helt|selv|aldrig|blot|bare|endelig|videre)$/u,
  words('de alle disse mine dine sine vore nogle andre ingen denne dette måske hele store første sidste flere begge begges ofte lige mange hendes deres danske nye gamle private visse unge samme samtlige følgende ministre sådanne enkelte hvide små ene'),
);
const SWEDISH_TO_OR_THAT = toBefore(
  /(?<!orn|arn|ern)(?:a|as)$|[åÅ]s?$|(?:se|ge|bli|bo|tro)s?$|^(?:ske|dö|le|be|te|inte|också|alltid|bättre|helt|aldrig|ens|verkligen)$/u,
  words('andra alla våra dessa denna detta mina dina sina båda flera egna samma stora sådana några många hela vilka vissa inga enda olika nya små sista första svenska finska så på då deras unga gamla fria vanliga höga mamma pappa udda eventuella vilja'),
);

/** Before a word that starts so, the Italian article is lo ("[lo] zio", "[lo] studio"). */
const ITALIAN_AFTER_ARTICLE_LO = /^(?:s[bcdfghklmnpqrtvz]|z|gn|p[sn]|x|y|i[aeiou])/u;
const ITALIAN_VERBS_IN_ST = words('sto stai sta stanno stava stavano spero spera spinge spinse sposa sposò scrive scopre scoprì scoprono');
/** "[Lo] hai fatto", you did it: right for 431 of 441 (UD treebanks, 27 Dec 2026); every one was "the" before, 213 of them right. */
const ITALIAN_LO: readonly Rule[] = [[({ next }) => next !== undefined && (!ITALIAN_AFTER_ARTICLE_LO.test(next) || ITALIAN_VERBS_IN_ST.has(next)), OBJECT_PRONOUN]];
/** "Tu [sei]", "non [sei]": you are. */
const ITALIAN_BEFORE_ARE = words('tu ti non ci mi se che chi dove come perché ora quanto già');
/** "E [sei] facoceri", six warthogs; "[sei] stanco", "[sei] arrivati" and "[sei] felice?" are the verb. */
const ITALIAN_SIX: readonly Rule[] = [
  [({ last, next, startsSentence }) => !startsSentence && !isIn(ITALIAN_BEFORE_ARE, last) && ends(/[ie]$/u, next) && !ends(/[aiu]t[ie]$|^(?:di|le|e|che|gentile|felice|grande|forte|dove|come|anche|sempre)$/u, next), 'numeral'],
];

/** After Portuguese se, these start a clause of their own: "[se] ele vier", "[se] houver". */
const PORTUGUESE_AFTER_IF = words('o os as um uma você vocês ele ela eles elas eu nós isso isto este esta estes estas esse essa alguém algum alguma houver houvesse for fosse forem quiser quiserem puder pudesse tiver tivesse estiver estivesse der fizer não todos todas');
/** "[Sabe] se": whether. */
const PORTUGUESE_BEFORE_IF = words('saber sabe sei ver perguntou pergunta perguntar dúvida questão avaliar decidir verificar ignora sabem sabia sabemos perguntam como mesmo só exceto salvo mas');
/**
 * Portuguese se is a pronoun ("esticando-[se]", "que [se] chama"), or "if" where a clause starts. Every one was shown as
 * "if", which is right for 238 of 1,217 in UD Bosque; with the rules 1,142 are right (27 Dec 2026).
 */
const PORTUGUESE_SE: readonly Rule[] = [
  [({ joinedToLast }) => joinedToLast, 'pronoun'],
  [({ last, next, startsSentence }) => startsSentence || isIn(PORTUGUESE_AFTER_IF, next) || isIn(PORTUGUESE_BEFORE_IF, last), 'conjunction'],
  [({ last, next }) => (last === undefined || isIn(words('e ou'), last)) && ends(/(?:r|sse|ssem|rem|rmos)$|^(?:a|é|há|está|ainda)$/u, next), 'conjunction'],
  [() => true, 'pronoun'],
];

/** "[Foi] procurar", went to look for. */
const PORTUGUESE_INFINITIVE = /[aei]r$/u;
/** Words after "was" that end as an infinitive does. */
const NOUNS_IN_R = words('ser lugar qualquer melhor maior menor pior autor diretor professor particular popular militar titular sequer');

/** Grammar words of two classes, whose own short definitions the class chooses among (dictionary/grammar-senses.ts). */
/** What follows "if", and never "about" or "in", in Danish, Norwegian and Swedish: the subject of its clause, or "not". */
const SUBJECT_AFTER_IF = words('jeg jag du han hun hon vi man i ni dere ikke inte ikkje eg ho dei');
/** "[Om] det regner": these are "if" only where a clause starts; "tale [om] det" is about it. */
const SUBJECT_OR_OBJECT = words('det de den der en et ett noen noe nogen noget någon något alle alla dette denne detta denna');
/** "Jeg vet ikke [om] det går", whether. */
const BEFORE_WHETHER = words('ikke inte ikkje selv även som på se eller spurte spurgte undrar undrer undre fråga spørge spørre lurer');
/** Scandinavian om is "if, whether" before a subject, elsewhere "about" or "in". */
const ABOUT_OR_IF: readonly Rule[] = [
  // "[Selv] om", "[även] om": although; "tale [om], hvordan" and "fråga [om] hur" are about something.
  [({ last }) => isIn(words('selv även'), last), 'conjunction'],
  [({ next }) => isIn(SUBJECT_AFTER_IF, next), 'conjunction'],
  [({ last, next }) => (last === undefined || BEFORE_WHETHER.has(last)) && isIn(SUBJECT_OR_OBJECT, next), 'conjunction'],
  [({ startsSentence }) => startsSentence, 'conjunction'],
];

/** Words that follow "who, which, that" and not "as": helping verbs, subjects, prepositions and adverbs of its clause. */
const AFTER_WHO = words(
  'er var har hadde havde hade kan kunne skal skulle vil ville må måtte får fikk fik fick blir ble bliver blev ska skall vill är kunde måste bör fanns finns finnes findes gir giver ger gikk gik gick går gjør gjorde gør gör ser så sa sagde sade sier siger säger kom kommer sto stod står lå låg ligger bor skjer sker hender heter hedder ' +
  'jeg jag du han hun hon vi man de ni dere det ikke inte aldri aldrig også också alltid altid altså bare bara nå nu ofte ofta selv fortsatt stadig fremdeles faktisk virkelig allerede redan bäst dessutom på til till med gjennom gennem genom etter efter under uten uden utan direkte direkt gjerne gärna helt',
);
/** How a verb ends that follows "who, which, that" ("som [bodde]"); most nouns and adjectives after "as" end otherwise. */
const VERB_AFTER_WHO = /(?:er|ar|et|at|it|ede|te|de|od|t|s)$/u;
const AFTER_AS = words('en et ett ei om för helst regel følge exempel eksempel mulig möjligt kjent kendt sagt sådan den dette sin sitt sit mor far barn lærer leder politiker journalist forfatter forventet følger tidligere første');
const BEFORE_AS = words('så samme samma slik slike sådan sådana sådant like lige lika likesom ut ud opp op rolle rollen ord betraktes betragtes betraktas regnes räknas regnet kjent kendt känd brukt brugt används oppfattes oppleves oppleve fremstår fungerer fungerar jobber jobbet arbejder arbetar sent begynte bedre');
/** "Det [som] teller", "noe [som] skjer". */
const BEFORE_WHO = words('det de dem den dei hva hvad vad hvem hvilken noe noen noget nogen något någon alt allt alle alla mange mennesker människor folk ingen samtidig samtidigt første siste eneste');
/** Scandinavian som is "as, like" before what somebody is or is compared with, elsewhere "who, which, that". */
const WHO_OR_AS: readonly Rule[] = [
  [({ next }) => isIn(AFTER_WHO, next), 'pronoun'],
  [({ startsSentence, last, next }) => startsSentence || isIn(BEFORE_AS, last) || isIn(AFTER_AS, next), 'conjunction'],
  [({ last }) => last === undefined || BEFORE_WHO.has(last), 'pronoun'],
  [({ next }) => next !== undefined && !VERB_AFTER_WHO.test(next), 'conjunction'],
  [() => true, 'pronoun'],
];
/** Danish der after these is "there" ("at [der] er", "er [der] kaffe?"); after a comma or a noun it is "who, which, that". */
const DANISH_BEFORE_THERE = words('at er men var hvor om og hvis kan blev skal fordi så når kommer da bliver må indtil har mens vil ville kunne skulle findes sker selvom siden inden før end end hvordan hvorfor sidder sad står stod ligger lå bor opstår havde kom gik går eller som');
const DANISH_THERE_OR_WHO: readonly Rule[] = [
  [({ printed, last, next }) => printed === 'Der' || isIn(DANISH_BEFORE_THERE, last) || ends(/.{2}es$/u, last) || (last !== undefined && isIn(words('en et ingen ikke være nogen intet'), next)), 'adverb'],
  [() => true, 'pronoun'],
];
/** "[Selv] om", "[selv] barn": even, though; "seg [selv]", "han [selv]": himself. */
const EVEN_OR_SELF: readonly Rule[] = [
  [({ last, next }) => next === 'om' || last === undefined || isIn(words('men og at for som er'), last), 'adverb'],
];
/** Before Dutch "than": "groter [dan]", "meer [dan]", "anders [dan]"; elsewhere dan is "then". */
const DUTCH_COMPARISON = /.{2}er$|^(?:meer|minder|anders|andere|liever|eerder)$/u;
const DUTCH_THEN_OR_THAN: readonly Rule[] = [
  [({ last, earlier, next }) => !isIn(words('ook wel niet toch maar'), next) && last !== undefined && [last, earlier].some((word) => ends(DUTCH_COMPARISON, word) && !isIn(words('er hier daar maar weer onder over zeker'), word)), 'conjunction'],
  [({ last, next }) => last !== undefined && isIn(words('de het een ik jij jullie voorheen normaal vorig'), next), 'conjunction'],
  [() => true, 'adverb'],
];

const DUTCH_HOURS = words('één twee drie vier vijf zes zeven acht negen tien elf twaalf half kwart ongeveer middernacht');
/** Dutch om is "to" before an infinitive further on ("[om] te eten"), but "at" in "[om] acht uur" and "about" in "het gaat [om] geld". */
const DUTCH_AT_OR_TO: readonly Rule[] = [
  [({ next, endsClause }) => (next === undefined && !endsClause) || isIn(DUTCH_HOURS, next), 'preposition'],
  [({ last, next }) => next !== 'te' && isIn(words('gaat gaan ging gingen draait draaide vraagt vragen vroeg vroegen strijd geeft'), last), 'preposition'],
];

/** What follows German "when" where a clause starts: its subject, a day or a place ("[als] er kam", "[als] nach drei Tagen"). */
const GERMAN_AFTER_WHEN = words(
  'ich du er sie es wir ihr man der die das dies dieser diese dieses jemand niemand mein meine sein seine ihre unser unsere sich mir mich ihm ihn uns ihnen plötzlich dann endlich keiner einer in im nach vor bei an am ab auf mit',
);
/**
 * German als is "when" only where a clause starts; elsewhere it is "as" or "than". Every one was shown as "when" until
 * 27 Dec 2026, which is right for 137 of 1,575 in UD German GSD.
 */
const GERMAN_WHEN: readonly Rule[] = [
  [({ last, next }) => (last === undefined || isIn(words('erst aber'), last)) && isIn(GERMAN_AFTER_WHEN, next), 'conjunction'],
  [() => true, 'preposition'],
];

/** "[Damit] du kommst", so that; elsewhere damit is "with it" (149 of 159 in UD German GSD; every one was "so that"). */
const GERMAN_SO_THAT: readonly Rule[] = [
  [({ last, next }) => last === undefined && isIn(words('ich du er sie es wir ihr man die der das dieser diese dieses jeder alle mein meine unser unsere'), next), 'conjunction'],
  [() => true, 'adverb'],
];
/** "[Laut] der Polizei", "[laut] Angaben", according to; "er lachte [laut]", loudly. */
const GERMAN_ACCORDING_TO: readonly Rule[] = [
  [({ startsSentence, next, nextPrinted, lists }) => next !== undefined && (startsSentence || lists.has('articles', next) || /^\p{Lu}/u.test(nextPrinted ?? '')), 'preposition'],
  [() => true, 'adjective'],
];
/** "[Während] er schlief", while; "[während] des Krieges", during. */
const GERMAN_WHILE: readonly Rule[] = [
  [({ last, startsSentence, next }) => (startsSentence || last === undefined) && !ends(/^(?:der|des|dem|den)$|.(?:er|es|em|en|s)$/u, next), 'conjunction'],
  [() => true, 'preposition'],
];

/** An infinitive with zu: "zu suchen", "anzusehen". */
const GERMAN_INFINITIVE_WITH_ZU = /(?<!\p{L})(?:zu\s+\p{Ll}+n|\p{Ll}{2,}zu\p{Ll}{2,}n)(?!\p{L})/u;
/**
 * "[Um] Feuer zu suchen", in order to; elsewhere um is "around" or "at", and "sich [um] sie zu kümmern" is no "in
 * order to" either. Right for 383 of the 405 places with zu after it in UD German GSD, LIT and HDT.
 */
const GERMAN_IN_ORDER_TO: readonly Rule[] = [
  [({ last, next, restOfClause }) => last !== 'sich' && next !== 'so' && GERMAN_INFINITIVE_WITH_ZU.test(restOfClause), 'conjunction'],
];

/** "[Var] och en", "[var] tredje": each. */
const SWEDISH_AFTER_EACH = words('och sida dag sin sitt andra tredje fjärde femte');
/** Inside a clause Swedish var is "was, were": "hon [var] tvungen" showed "each". Right for 150 of 156 (UD Talbanken and PUD). */
const SWEDISH_WAS: readonly Rule[] = [
  // "[Var] bor du?" (where); "[Var] du där?" (were).
  [({ startsSentence, asks, next }) => startsSentence && asks && next !== undefined && !SWEDISH_SUBJECT_OR_ARTICLE.has(next), 'adverb'],
  [({ next }) => isIn(SWEDISH_AFTER_EACH, next), 'determiner'],
  [({ last, next }) => last !== undefined && next !== 'som', VERB],
];

/** Before Italian "to her" and "them": "non [le] piace", "ce [le] dà". */
const ITALIAN_BEFORE_A_PRONOUN = words('non ce ve me te se che chi');
/** How a noun, an adjective or "our" ends after the article for several: "[le] nostre vite", "[le] ali". */
const ITALIAN_SEVERAL = /[ei]$/u;
/** Verbs that end the same way. */
const ITALIAN_VERBS_AFTER_LE = words('venne rispose disse chiese permise piace dice deve pone viene mise diede fece impedisce vide prese porse volle piacque cadde tolse');
/** "[Le] nostre vite", the: 793 of 797 (UD Italian PUD, ParlaMint and MarkIT); the sentence's translation chose "to her". */
const ITALIAN_THE: readonly Rule[] = [
  [({ last, next }) => !isIn(ITALIAN_BEFORE_A_PRONOUN, last) && ends(ITALIAN_SEVERAL, next) && !isIn(ITALIAN_VERBS_AFTER_LE, next), 'article'],
];

/** The past of "to go" and of "to be", which Spanish and Portuguese write alike: "[Fui] al mercado" (went), "[fui] feliz" (was). */
const wentOrWas = (forms: string, isGoing: Rule[0]): Readonly<Record<string, readonly Rule[]>> =>
  Object.fromEntries(forms.split(' ').map((form) => [form, [[isGoing, VERB], [() => true, 'auxiliary']]]));

/** What is had or done: "have [a dog]", "did [that]", "do [all] their work"; and "had [to] go". */
const ENGLISH_OBJECT = words('that this it what a an the all my your his her our their some something nothing anything everything so better things more much many no one two three');
/** "Has [burned]", "have [been]", "had [not] gone". */
const ENGLISH_AFTER_HAVE = /^(?:not|never|hardly|scarcely|barely|recently|really|finally|already|always|also|ever|just|been|had|made|got|done|gone|come|become|found|left|put|said|told|heard|lost|kept|brought|taught|caught|thought|built|sent|felt|met)$|..(?:ed|en|wn)$/u;
const ENGLISH_QUESTION = words('what how why where when who which much many');
/** Right 206 of 215 times for the verb and 243 of 248 for the helping word (UD English EWT, 28 Dec 2026). */
const ENGLISH_HAVE: readonly Rule[] = [
  [({ next }) => next === undefined || next === 'to' || ENGLISH_OBJECT.has(next), VERB],
  [({ next }) => ends(ENGLISH_AFTER_HAVE, next), 'auxiliary'],
];
/** "You [did] that on purpose", but "[Did] that hurt?" and "What [does] it cost?". */
/**
 * Before the verb and never before the helping word: 33 of 33 (UD English EWT). Of "we'll" and "didn't", the word before
 * is what stands after the apostrophe.
 */
const ENGLISH_BEFORE_TO_DO = words('to will can could must should shall might may would not ll d t');
const ENGLISH_DO: readonly Rule[] = [
  // "What to [do]", "that's what we'll [do]", "I didn't [do] it".
  [({ last }) => isIn(ENGLISH_BEFORE_TO_DO, last), VERB],
  [({ last, next, startsSentence, asks }) => !startsSentence && !asks && isIn(ENGLISH_OBJECT, next) && !isIn(ENGLISH_QUESTION, last), VERB],
];

const ENGLISH_BEFORE_A_PLACE: readonly Rule[] = [[({ next }) => isIn(words('the a an it him her them us me you his my our your their this that'), next), 'preposition']];

const GRAMMAR_WORD_RULES: Readonly<Record<string, Readonly<Record<string, readonly Rule[]>>>> = {
  en: {
    have: ENGLISH_HAVE,
    has: ENGLISH_HAVE,
    had: ENGLISH_HAVE,
    do: ENGLISH_DO,
    does: ENGLISH_DO,
    did: ENGLISH_DO,
    // "[As] he slept", while he slept; 32 of 32.
    as: [
      // "As far [as] he could".
      [({ earlier }) => earlier === 'as', 'adverb'],
      [({ last, next }) => isIn(words('i he she they we'), next) || (next === 'the' && (last === undefined || last === 'and')), 'conjunction'],
    ],
    // "The holidays were [over]."
    over: [[({ last, next }) => isIn(words('is was were are be'), last) && (next === undefined || isIn(words('and but now'), next)), 'adverb']],
    // "A very [long] handle"; "it did not take [long]".
    long: [[({ last, next }) => next !== undefined && isIn(words('a the this that his her its their my your very'), last), 'adjective']],
    // "She walked [past] him", "[round] the pot"; elsewhere they are nouns.
    past: [...ENGLISH_BEFORE_A_PLACE, [({ last }) => isIn(words('drove walked went ran flew rode drive walk go run fly ride driving walking going running'), last), 'preposition']],
    round: ENGLISH_BEFORE_A_PLACE,
    // "Dig a [well]."
    well: [[({ last, next }) => isIn(words('a the this'), last) && next === undefined, NOUN]],
  },
  // "Yemekten [sonra]", after the meal; "beni [sonra] ara", call me later.
  tr: {
    sonra: [[({ last }) => !ends(/[dt][ae]n$/u, last), 'adverb']],
    // "[Geçen] yıl", last year; "önümüzden [geçen] arabalar", the cars that go by.
    geçen: [[({ next }) => !ends(TURKISH_TIME, next), VERB]],
  },
  hi: {
    // "बंद [कर] दो", close it; "सोच [कर]" is "having thought".
    कर: [[({ next }) => ends(HINDI_AFTER_DO, next), VERB]],
    // "मैं [आम] खाता हूँ", I eat a mango; elsewhere it is "common".
    आम: [[({ last, next }) => isIn(words('खा खाता खाती खाते खाना खाओ खाया खाए मीठा मीठे पके'), next) || isIn(words('पका पके मीठा मीठे कच्चा कच्चे'), last), NOUN]],
    // "टिप्पणी [की]।", made a remark; elsewhere "of". In UD Hindi PUD 54 of the 55 verbs stand so, and 4 of the 454 others.
    की: [[({ next, endsClause }) => endsClause || isIn(HINDI_AFTER_A_VERB, next), VERB]],
    सो: [[({ next }) => isIn(HINDI_AFTER_SLEEP, next), VERB]],
    // "मुझे पानी [दो]", give me water; "दो" alone and "से दो" are "two".
    दो: [[({ last, next }) => next === undefined && last !== undefined && !isIn(words('सिर्फ़ सिर्फ केवल से बस और या'), last), VERB]],
    // "काली [घटा] छाई है", dark clouds; elsewhere "[घटा] दो", turn it down, and "दस [घटा] दो", ten minus two.
    घटा: [[({ last, next }) => isIn(words('काली घनी सावन'), last) || isIn(words('छाई छा छाने'), next), NOUN], [() => true, VERB]],
    बस: [[({ last, next }) => isIn(HINDI_AFTER_BUS, next) || isIn(HINDI_BEFORE_BUS, last), NOUN]],
  },
  da: {
    at: DANISH_TO_OR_THAT,
    der: DANISH_THERE_OR_WHO,
    om: ABOUT_OR_IF,
    som: WHO_OR_AS,
    selv: EVEN_OR_SELF,
    // "[Sig] mig det", tell me.
    sig: [[({ startsSentence, next }) => startsSentence && next !== undefined && next !== 'selv', VERB]],
    få: FEW_OR_GET,
    så: AFTER_SUBJECT,
    ved: DANISH_KNOW_OR_BY,
    // "De har en [have]", "De har en stor [have]"; "Jeg vil en dag [have] det".
    have: [
      [({ last, earlier }) => isIn(DANISH_BEFORE_A_GARDEN, last) || (isIn(DANISH_BEFORE_A_GARDEN, earlier) && !isIn(words('dag gang'), last)), NOUN],
      [() => true, VERB],
    ],
  },
  // Like: "just as, equally" 180 of 182; "to like" after a modal verb (classFromWordBefore).
  nb: { om: ABOUT_OR_IF, som: WHO_OR_AS, selv: EVEN_OR_SELF, få: FEW_OR_GET, så: AFTER_SUBJECT, like: [[({ last, lists }) => last !== undefined && lists.has('infinitive-before', last), VERB], [() => true, 'adverb']] },
  sv: {
    att: SWEDISH_TO_OR_THAT,
    om: ABOUT_OR_IF,
    som: WHO_OR_AS,
    få: SWEDISH_FEW_OR_GET,
    var: SWEDISH_WAS,
    // "Fem impalor och [sex] vårtsvin": six.
    sex: [[({ next }) => next !== undefined && !isIn(words('och med eller är'), next), 'numeral']],
  },
  nl: {
    dan: DUTCH_THEN_OR_THAN,
    om: DUTCH_AT_OR_TO,
    // "Alles komt [goed]", all will be well; never the rare verb "to supply with goods".
    goed: [[() => true, ANY_BUT_VERB]],
    // "We zwemmen in het [meer]", but "het [meer] dan waard" and "een [meer] uitgebreide keuze".
    meer: [
      [({ last, next }) => (isIn(words('het dit'), last) && next !== 'dan') || (last === 'een' && (next === undefined || isIn(words('in van met bij en op waar'), next))), NOUN],
      [() => true, 'adverb'],
    ],
    zijn: [
      // Right for 1,843 of 2,026; before, every one was shown as "are, be", which 981 are not.
      [({ last, next, lists }) => next === undefined || (isGrammarWord(next, lists) && !DUTCH_AFTER_HIS.has(next)) || isIn(DUTCH_BEFORE_ARE, last), VERB],
      [(place) => isPluralSubject(place) || (!afterPreposition(place) && ends(DUTCH_PAST_PARTICIPLE, place.next)), VERB],
      [() => true, 'pronoun'],
    ],
  },
  de: {
    als: GERMAN_WHEN,
    damit: GERMAN_SO_THAT,
    laut: GERMAN_ACCORDING_TO,
    während: GERMAN_WHILE,
    um: GERMAN_IN_ORDER_TO,
    sein: [
      [({ last, next, lists }) => next === undefined || isGrammarWord(next, lists) || last === 'zu', VERB],
      [() => true, 'determiner'],
    ],
  },
  fr: {
    // "Mes [si] beaux poils", "elle est [si] belle": so, such.
    si: [[({ last, next }) => next !== undefined && isIn(words('mes tes ses mon ton son un une des est sont était étaient'), last), 'adverb']],
    // "[Puis]-je", "je ne [puis]": can.
    puis: [[({ joined, last }) => joined === 'je' || isIn(words("je ne n'"), last), VERB]],
    // "Un vélo [neuf]" is new, "[neuf] heures" and "dix-[neuf]" nine.
    neuf: [[({ last, next }) => next === undefined && last !== undefined && !isIn(words('cent mille vingt les à de et a le'), last), 'adjective'], [() => true, NOUN]],
    été: [[({ last }) => isIn(words("l' cet un en d' chaque"), last), NOUN]],
    est: [[({ last, earlier, lists }) => last === "l'" && earlier !== undefined && lists.has('prepositions', earlier), NOUN]],
    être: [[({ last }) => isIn(words("un cet d'un chaque tout"), last), NOUN]],
  },
  uk: { їм: [[({ last }) => last === 'я', VERB]] },
  pl: {
    // "[Bądź] cicho!", be quiet; elsewhere "or".
    bądź: [[({ startsSentence, next }) => startsSentence && next !== undefined, VERB]],
    je: [[({ last }) => isIn(words('on ona ono kto nie dziecko pies kot'), last), VERB], [() => true, 'pronoun']],
  },
  // "Vivo [solo]", I live alone; inside a sentence it is "only".
  // "Eu [como] pão", I eat bread; "Mostra-me [como]", show me how.
  pt: {
    // Not before às, which tells the hour ("foi às 12h10").
    ...wentOrWas('fui foi fomos foram', ({ next }) => isIn(words('ao aos à até embora ter'), next) || (ends(PORTUGUESE_INFINITIVE, next) && !isIn(NOUNS_IN_R, next))),
    se: PORTUGUESE_SE,
    // "Foi [embora]", went away; elsewhere "although".
    embora: [[({ last }) => isIn(words('foi fui fomos foram ir vai vou vamos vão ia indo ido vá'), last), 'adverb']],
    como: [[({ last }) => last === 'eu', VERB], [({ last }) => ends(/-(?:me|te|nos|lhes?)$/u, last), 'adverb']],
  },
  es: {
    ...wentOrWas('fui fue fuimos fueron fuiste', ({ last, next }) => isIn(words('a al hacia'), next) || isIn(words('me te se nos os'), last)),
    como: [[({ last }) => last === 'yo', VERB]], solo: [[({ last, next }) => last !== undefined && next === undefined, 'adjective']], estado: [...NOUN_AFTER_ARTICLE, [({ last }) => isIn(words('de su este cada'), last), NOUN]], ser: [[({ last }) => isIn(words('el un del cada'), last), NOUN]], poder: NOUN_AFTER_ARTICLE },
  it: {
    lo: ITALIAN_LO,
    le: ITALIAN_THE,
    sei: ITALIAN_SIX,
    dai: [[({ last }) => isIn(words('mi ti ci vi gli me te glielo'), last), VERB]],
    stato: [...NOUN_AFTER_ARTICLE, [({ last }) => isIn(words('lo di uno questo'), last), NOUN]],
  },
};

/** The last two words before, a number counted as one ("efter 5 [mål]"). */
const LAST_WORDS = /(?:([\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*)\s+)?([\p{L}\p{N}][\p{L}\p{M}\p{N}-]*(?:['’](?=$)|(?=\s+$)))\s*$/u;
const SENTENCE_START = /(?:^|[.!?…:।]["»”']?\s)\s*[¿¡"«“'—–-]*\s*$/u;
const ASKS = /^[^.!?…]*\?/u;
const JOINED_WORD = /^-(\p{L}+)/u;
const NEXT_WORD = /^\s+(l['’]|\p{L}[\p{L}\p{M}-]*)/iu;

const CLAUSE_END = /^\s*(?:$|[।,.!?;:])/u;
const REST_OF_CLAUSE = /^[^।,.!?;:]*/u;
function placeOf(before: string, lang: string, printed: string, after: string): Place {
  const plain = (word: string | undefined) => word?.toLowerCase().replace('’', "'");
  const [, earlier, last] = LAST_WORDS.exec(before) ?? [];
  const next = NEXT_WORD.exec(after)?.[1];
  return {
    word: printed.toLowerCase(),
    printed,
    last: plain(last),
    lastPrinted: last,
    earlier: plain(earlier),
    startsSentence: SENTENCE_START.test(before),
    asks: ASKS.test(after),
    joinedToLast: /\p{L}-$/u.test(before),
    joined: plain(JOINED_WORD.exec(after)?.[1]),
    next: plain(next),
    nextPrinted: next,
    endsClause: CLAUSE_END.test(after),
    restOfClause: REST_OF_CLAUSE.exec(after)?.[0] ?? '',
    lists: grammarLists(lang),
  };
}

/**
 * The class of a word with rules of its own, which tell more than an article before it does: "een [meer] uitgebreide
 * versie" showed "lake". Undefined for a word without them, and where they do not tell.
 */
export function classByOwnRules(before: string, lang: string, printed: string, after: string): string | undefined {
  const rules = GRAMMAR_WORD_RULES[primaryLanguage(lang)]?.[printed.toLowerCase()];
  if (!rules) return undefined;
  const place = placeOf(before, lang, printed, after);
  return rules.find(([holds]) => holds(place))?.[1];
}

/** The class of `printed` between `before` and `after`, where the words beside it tell; else undefined. */
export function classByNeighbours(before: string, lang: string, printed: string, after: string, grammarWord: boolean): string | undefined {
  const language = primaryLanguage(lang);
  const own = GRAMMAR_WORD_RULES[language]?.[printed.toLowerCase()];
  const rules = own ?? (grammarWord ? undefined : RULES[language]);
  if (!rules && !COMMANDS[language]) return undefined;
  const place = placeOf(before, lang, printed, after);
  if (isCommand(language, place) || isUnsaidSubject(language)(place)) return VERB;
  return rules?.find(([holds]) => holds(place))?.[1];
}
