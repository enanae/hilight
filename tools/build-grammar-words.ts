/**
 * Writes src/text/grammar/<lang>.txt: the language's grammar words, counted in real text, for the rules that read a
 * word through the words around it. Before 11 Dec 2026 each list was typed by hand for one to eleven languages, so a
 * rule learned on Spanish did nothing in Norwegian or Swedish (Ane, 11 Dec: "things we learned from the Spanish
 * rounds should have carried over to other languages"). One line per list, "name: word word ...":
 *
 * - prepositions: words used as prepositions (or postpositions) at least half the time ("om", "for", "til").
 * - articles: words always followed by a noun, or an adjective or a number before one ("un", "en", "ein"): the word
 *   after one is read as a noun (src/text/degree-words.ts).
 * - articles-or-pronouns: articles that also stand before a verb as pronouns ("la vi", I saw her): the word after
 *   one is a noun unless it can be a verb.
 * - before-noun: adjectives that stand before a noun ("gran", "liten"): after article and such an adjective, a noun.
 * - degree: words that come only before an adjective or adverb ("muy", "veldig"): the word after one is either.
 * - infinitive-before: words after which comes an infinitive ("å", "vil", "kan"): the word after one is a verb.
 * - between: short adverbs that stand between those and the infinitive ("vil også drikke").
 * - joined: words that are a preposition and an article joined ("del=de+el", "im=in+dem").
 * - grammar: the closed-class words (prepositions, articles, pronouns, conjunctions, auxiliaries, particles) and the
 *   commonest adverbs, for phrase matching (src/phrases/grammar-words.ts) and expressions (tools/build-expressions.mjs).
 * - personal: articles, possessives and personal pronouns.
 * - reflexive: the reflexive pronoun as a dictionary writes it in an expression ("seg", "se", "sich"), then the
 *   pronouns that stand in its place in the first and second person, each with its subject ("meg=jeg", "deg=du"):
 *   "være lei seg" is found in "jeg er lei meg", but "gi seg" (give up) not in "hun ga meg" (she gave me)
 *   (src/phrases/expressions.ts).
 * - negation: the words that say "not" ("ikke", "no", "nicht"), which may stand inside an expression ("så seg ikke for").
 * - common: the commonest nouns, verbs and adjectives, by dictionary form.
 * - pronouns: personal pronouns, not possessives, used as one at least 60% of the time ("je", "ils", "mir", "lhe"):
 *   each keeps its own place in the reader's word list, never saved under another person's or case's pronoun.
 * - subject: personal pronouns used as a subject at least 60% of the time ("jeg", "hun"): at a clause's start, the
 *   word after one is a verb ("Hun lytter", she listens, not "a listener") (src/text/degree-words.ts).
 * - conjunctions: words that join clauses ("og", "men", "fordi"), after which a clause starts.
 * - noun-after: words after which a word is a noun far more often than a verb ("i", "til", "sin", "store"): a spelling
 *   that may be either (frykter: the noun frykt's plural, or "fears") is read as the noun after one.
 * - verb-after: words after which a word is a verb far more often than a noun ("har", "ble"): such a spelling is read
 *   as the verb ("har landet", has landed; not "the country").
 * - mostly-noun, mostly-verb, mostly-adjective: words used as that class at least 80% of the times they are a noun,
 *   verb, adjective or adverb ("dress", "playing", "little"). Where no translation can choose a sense (an English book
 *   read in English), the word's senses of that class come first (src/text/degree-words.ts). No mostly-adverb list:
 *   treebanks tag joining words such as "though" adverbs, which a reader takes as conjunctions.
 * - bare-infinitive: verbs, by dictionary form, that most often have an infinitive after them with no infinitive
 *   marker ("la", let: "la meg gå"). A spelling that is a form of such a verb and of another ("la": la, or the past of
 *   legge) is read as that verb only with an infinitive after it ("de la en plan" is legge) (src/app/frame-lemma.ts).
 *
 *   TOOL=build-grammar-words npx rolldown -c tools/rolldown-tool.config.mjs
 *   node tools/ud-fetch.mjs | while read -r line; do node /tmp/build-grammar-words.mjs $line; done
 *
 * Counts come from the Universal Dependencies treebanks of tools/ud-treebanks.json (credited in public/forms/NOTICE.txt).
 * Thresholds are the same in every language; a list the text gives no words for is left empty (Chinese has no articles).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tableKey } from '../src/forms/table';
import { reflexiveListLine } from '../src/text/verbs';

interface Token {
  form: string;
  lemma: string;
  /** Part of a name or a foreign stretch ("Bank of America" in a Spanish text). */
  foreign: boolean;
  upos: string;
  feats: string;
}

/**
 * The class a reader would give the word, where the treebank's tag says something else.
 *
 * - Chinese GSD tags affixes as particles (家 in 科学家, 大 in 大学; XPOS SFN, PFA). The app's splitter keeps those
 *   inside their word, so they are not words to a reader at all: left out, as foreign words are (X).
 * - Korean Kaist tags a whole word (eojeol) by its ending, so a verb or noun with a joining ending is a conjunction
 *   ("있고", "보면", "한국과"). Its XPOS names the stem first: p... a verb or adjective stem (px a helping verb),
 *   n... a noun. Such a word is its stem's class; one with no stem before the ending ("그리고", maj) stays.
 */
function readerClass(upos: string, xpos: string): string {
  if (/^[SP]F[NAV]$/u.test(xpos)) return 'X';
  if ((upos === 'CCONJ' || upos === 'SCONJ') && xpos.includes('+')) {
    if (xpos.startsWith('px')) return 'AUX';
    if (xpos.startsWith('p')) return 'VERB';
    if (xpos.startsWith('n')) return 'NOUN';
  }
  return upos;
}

/**
 * The dictionary form as the app's analysers give it.
 *
 * - Japanese GSD's lemma is UniDic's spelling (居る, 為る); its MISC keeps the usual one (PrevUDLemma=いる), which is
 *   what the app's analyser gives.
 * - Korean Kaist's lemma is the word's parts joined with "+" ("있+는", "그+는"); the dictionary form is the stem,
 *   with 다 after a verb's or adjective's stem (XPOS p...): 있다, 그.
 */
function usualLemma(lemma: string, xpos: string, misc: string): string {
  const usual = /(?:^|\|)PrevUDLemma=([^|]+)/u.exec(misc)?.[1];
  if (usual) return usual;
  if (!lemma.includes('+')) return lemma;
  const stem = lemma.split('+')[0]!;
  return /^p/u.test(xpos) ? `${stem}다` : stem;
}

/** The treebank's sentences, each its tokens (words, not the multiword tokens), and the multiword tokens' parts. */
function readTreebanks(language: string, files: readonly string[]): { sentences: Token[][]; joined: Map<string, Map<string, number>> } {
  const sentences: Token[][] = [];
  const joined = new Map<string, Map<string, number>>();
  for (const file of files) {
    let sentence: Token[] = [];
    let range: { form: string; end: number; parts: Token[] } | null = null;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line.startsWith('#')) continue;
      if (line === '') {
        if (sentence.length) sentences.push(sentence);
        sentence = [];
        continue;
      }
      const [id = '', form = '', given = '', tag = '', xpos = '', feats = '', , relation = '', , misc = ''] = line.split('\t');
      // An adjective that modifies an adjective or verb is an adverb to a reader: Norwegian tags "veldig" (very) and
      // "svært" as adjectives with the relation advmod.
      const upos = readerClass(tag === 'ADJ' && relation === 'advmod' ? 'ADV' : tag, xpos);
      const lemma = usualLemma(given, xpos, misc);
      if (id.includes('.')) continue;
      if (id.includes('-')) {
        range = { form: tableKey(language, form.toLowerCase()), end: Number(id.split('-')[1]), parts: [] };
        continue;
      }
      const token = { form: tableKey(language, form.toLowerCase()), lemma: tableKey(language, lemma.toLowerCase()), upos, feats, foreign: upos === 'PROPN' || upos === 'X' || /Foreign=Yes/u.test(feats) };
      sentence.push(token);
      if (range) {
        range.parts.push(token);
        if (Number(id) === range.end) {
          // Only a preposition joined with an article: "del", "au", "im". Not a verb with its pronouns ("dámelo").
          if (range.parts.length === 2 && range.parts[0]!.upos === 'ADP' && range.parts[1]!.upos === 'DET') {
            const split = range.parts.map((part) => part.form).join('+');
            let splits = joined.get(range.form);
            if (!splits) joined.set(range.form, (splits = new Map()));
            splits.set(split, (splits.get(split) ?? 0) + 1);
          }
          range = null;
        }
      }
    }
    if (sentence.length) sentences.push(sentence);
  }
  return { sentences, joined };
}

const add = <K>(map: Map<K, number>, key: K, by = 1) => map.set(key, (map.get(key) ?? 0) + by);
/** What may come next inside a noun phrase: "en svært stor hund", "una de las". */
const NOMINAL = new Set(['NOUN', 'PROPN', 'ADJ', 'NUM', 'DET', 'ADV', 'PRON']);
const CLOSED = new Set(['ADP', 'DET', 'PRON', 'CCONJ', 'SCONJ', 'AUX', 'PART']);
const CONTENT = new Set(['NOUN', 'VERB', 'ADJ']);
const isPersonalPronoun = (token: Token) => token.upos === 'PRON' && /PronType=Prs/u.test(token.feats);
const isArticle = (token: Token) => token.upos === 'DET' && /PronType=Art|Definite=Ind/u.test(token.feats);
const isPersonal = (token: Token) => (token.upos === 'PRON' && /PronType=Prs/u.test(token.feats)) || (token.upos === 'DET' && /PronType=Art|Poss=Yes/u.test(token.feats));
/** A pronoun's person and number, from its features: "Number=Sing|Person=1". */
const personNumber = (feats: string) => [/Number=\w+/u.exec(feats)?.[0] ?? '', /Person=\d/u.exec(feats)?.[0] ?? ''].join('|');
const isInfinitive = (token: Token) => (token.upos === 'VERB' || token.upos === 'AUX') && /VerbForm=Inf/u.test(token.feats);

/**
 * Words a list must hold that the treebanks give too seldom (news and blogs, not stories): Nynorsk's articles in a
 * Bokmål book and the stressed "one" (én, ett); ville and burde, whose verb after is often a participle (ville ha
 * gjort). Kept short: anything the counts can find, they find.
 */
const ADD: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  nb: { articles: ['ein', 'eit', 'én', 'ett'], 'infinitive-before': ['ville', 'burde'] },
  // The hand lists these languages had before they were counted (14 Dec): words too rare in the treebank to count.
  de: { joined: ['ans=an+das'] },
  en: { articles: ['an'] },
  fr: { articles: ['aux'], 'before-noun': ['autre', 'même'] },
  it: {
    articles: ['agli', 'ai', 'al', 'alla', 'alle', 'allo', 'degli', 'dei', 'del', 'della', 'dello', 'uno'],
    'before-noun': ['altra', 'altro', 'bel', 'bella', 'piccola', 'prima', 'vecchia'],
    joined: ['allo=a+lo', 'dallo=da+lo', 'nello=in+lo', 'sugli=su+gli', 'sui=su+i', 'sulle=su+le', 'sullo=su+lo'],
  },
  nl: { articles: ['een'], degree: ['zeer'] },
  pt: { articles: ['umas'], 'before-noun': ['mesmo', 'outra', 'outro'] },
  // Talbanken does not mark the reflexive (Reflex=Yes): Swedish "sig" and the other persons, as Norwegian has them.
  // The Finnish "not" is a verb with persons (Polarity=Neg on a verb, not a word of its own class).
  fi: { negation: ['ei', 'en', 'et', 'emme', 'ette', 'eivät'] },
  sv: { degree: ['väldigt'], reflexive: ['sig', 'mig=jag', 'dig=du', 'oss=vi', 'er=ni'] },
};

/** Minimum uses of a word for any list. */
const MIN = 5;
/** Uses a verb needs before what follows it says anything. */
const MIN_VERB_USES = 10;
/** Minimum uses for a rule word (articles, degree words, infinitive markers): a rule should rest on many cases. */
const MIN_RULE = 20;
/** For noun-after and verb-after: how many of the words after one, among nouns and verbs, must be of the class. */
const CLASS_AFTER = 0.95;
/** For mostly-<class>: how many of a word's uses as a noun, verb, adjective or adverb must be as the one class. */
const MOSTLY = 0.8;
/** The classes of words that carry meaning, as Universal Dependencies tags them, with the list each gives. */
const MOSTLY_LISTS: Record<string, string> = { NOUN: 'mostly-noun', VERB: 'mostly-verb', ADJ: 'mostly-adjective' };

interface Lists {
  [name: string]: string[];
}

function build(language: string, files: readonly string[]): Lists {
  const { sentences, joined } = readTreebanks(language, files);
  const count = new Map<string, number>();
  const byClass = new Map<string, Map<string, number>>();
  const nextNominal = new Map<string, number>();
  const nextVerb = new Map<string, number>();
  const nextAdjOrAdv = new Map<string, number>();
  const nextNoun = new Map<string, number>();
  /** The next word a verb, right after (nextVerb counts one after short adverbs too). */
  const nextVerbHere = new Map<string, number>();
  const asArticle = new Map<string, number>();
  const asPersonal = new Map<string, number>();
  const infinitiveNext = new Map<string, number>();
  const verbNext = new Map<string, number>();
  const personalPronoun = new Map<string, number>();
  const amidForeign = new Map<string, number>();
  const between = new Map<string, number>();
  const lemmas = new Map<string, number>();
  const reflexive = new Map<string, number>();
  const otherPersons = new Map<string, number>();
  const negation = new Map<string, number>();
  /** Verbs by dictionary form: how often, and how often a bare infinitive follows ("la meg gå", let me go). */
  const verbUses = new Map<string, number>();
  /** Personal pronouns as a subject ("jeg", "hun"): how often. */
  const subjectPronoun = new Map<string, number>();
  /** Personal pronouns that are not possessives ("ils", "lhe"): how often. */
  const pronounUses = new Map<string, number>();
  const possessive = new Map<string, number>();
  const bareInfinitive = new Map<string, number>();
  /** Each first- or second-person object pronoun's person and number ("Number=Sing|Person=1"), and the subject pronouns by theirs. */
  const personOf = new Map<string, string>();
  const subjects = new Map<string, Map<string, number>>();
  /** Adjectives right after an article: how often, and how often a noun follows ("en gammel mann"). */
  const afterArticle = new Map<string, number>();
  const afterArticleNoun = new Map<string, number>();
  for (const sentence of sentences) {
    sentence.forEach((token, i) => {
      if (token.upos === 'PROPN' || token.upos === 'PUNCT' || token.upos === 'SYM' || token.upos === 'X') return;
      const form = token.form;
      add(count, form);
      let classes = byClass.get(form);
      if (!classes) byClass.set(form, (classes = new Map()));
      add(classes, token.upos);
      if (isArticle(token)) add(asArticle, form);
      if (isPersonal(token)) add(asPersonal, form);
      if (isPersonalPronoun(token)) add(personalPronoun, form);
      if (token.upos === 'PRON' && /Reflex=Yes/u.test(token.feats)) add(reflexive, form);
      else if (isPersonalPronoun(token) && /Case=[^|]*(?:Acc|Dat)/u.test(token.feats) && /Person=[12]/u.test(token.feats)) {
        add(otherPersons, form);
        personOf.set(form, personNumber(token.feats));
      }
      if (isPersonalPronoun(token) && /Case=Nom/u.test(token.feats) && /Person=[12]/u.test(token.feats)) {
        const key = personNumber(token.feats);
        let forms = subjects.get(key);
        if (!forms) subjects.set(key, (forms = new Map()));
        add(forms, form);
      }
      if (/Polarity=Neg/u.test(token.feats) && (token.upos === 'PART' || token.upos === 'ADV')) add(negation, form);
      if (isPersonalPronoun(token) && /Case=Nom/u.test(token.feats)) add(subjectPronoun, form);
      if (isPersonalPronoun(token) && !/Poss=Yes/u.test(token.feats) && !token.foreign) add(pronounUses, form);
      if (/Poss=Yes/u.test(token.feats)) add(possessive, form);
      if (token.upos === 'VERB' && !token.foreign) {
        add(verbUses, token.lemma);
        // An infinitive within the next three words, with no infinitive marker, punctuation or conjunction before it.
        for (const later of sentence.slice(i + 1, i + 4)) {
          if (later.upos === 'PUNCT' || later.upos === 'SCONJ' || later.upos === 'CCONJ' || later.upos === 'PART') break;
          if ((later.upos === 'VERB' || later.upos === 'AUX') && /VerbForm=Inf/u.test(later.feats)) {
            add(bareInfinitive, token.lemma);
            break;
          }
        }
      }
      if (sentence[i - 1]?.foreign && sentence[i + 1]?.foreign) add(amidForeign, form);
      if (CONTENT.has(token.upos) && !/^\d/u.test(token.lemma)) add(lemmas, token.lemma);
      const next = sentence[i + 1];
      const previous = sentence[i - 1];
      if (token.upos === 'ADJ' && previous && isArticle(previous)) {
        add(afterArticle, form);
        if (next?.upos === 'NOUN') add(afterArticleNoun, form);
      }
      if (next) {
        if (NOMINAL.has(next.upos)) add(nextNominal, form);
        if (next.upos === 'VERB' || next.upos === 'AUX') add(nextVerb, form);
        if (next.upos === 'ADJ' || next.upos === 'ADV') add(nextAdjOrAdv, form);
        if (next.upos === 'NOUN') add(nextNoun, form);
        if (next.upos === 'VERB' || next.upos === 'AUX') add(nextVerbHere, form);
        // An infinitive next, or after one or two short adverbs or a negation ("vil også drikke", "kan ikke se").
        const skip = (t: Token | undefined) => t !== undefined && (t.upos === 'ADV' || t.upos === 'PART');
        const at = skip(next) ? (skip(sentence[i + 2]) ? i + 3 : i + 2) : i + 1;
        const after = sentence[at];
        if (after && (after.upos === 'VERB' || after.upos === 'AUX')) add(verbNext, form);
        if (after && isInfinitive(after)) {
          add(infinitiveNext, form);
          for (let k = i + 1; k < at; k++) add(between, `${form} ${sentence[k]!.form}`);
        }
      }
    });
  }
  const share = (map: Map<string, number>, form: string) => (map.get(form) ?? 0) / (count.get(form) ?? 1);
  const classShare = (form: string, ...upos: string[]) => upos.reduce((sum, c) => sum + (byClass.get(form)?.get(c) ?? 0), 0) / (count.get(form) ?? 1);
  // A word met mostly between names or foreign words ("the" in a German text) is not one of the language's own.
  const forms = [...count.keys()].filter((form) => (count.get(form) ?? 0) >= MIN && /\p{L}/u.test(form) && share(amidForeign, form) < 0.3).sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0));
  const ruleForms = forms.filter((form) => (count.get(form) ?? 0) >= MIN_RULE);

  const joinedWords = [...joined]
    .map(([form, splits]) => [form, [...splits].sort((a, b) => b[1] - a[1])[0]!] as const)
    .filter(([, [, n]]) => n >= MIN_RULE)
    .map(([form, [split]]) => `${form}=${split}`);
  const joinedForms = new Set(joinedWords.map((entry) => entry.split('=')[0]!));

  // Articles: used as an article at least half the time, and followed by the rest of a noun phrase. One that is also a
  // personal pronoun, however seldom, stands before a verb as one ("la vi", I saw her; "le dije"): the word after it is
  // a noun only when it cannot be a verb. Norwegian "en" is a pronoun too, but "one" (en må), not before an object.
  const articleLike = (form: string) => share(asArticle, form) >= 0.5 || joinedForms.has(form);
  const inNounPhrase = (form: string) => share(nextNominal, form) >= 0.75;
  const alsoPronoun = (form: string) => share(personalPronoun, form) >= 0.005 || share(nextVerb, form) >= 0.03;
  const articles = ruleForms.filter((form) => articleLike(form) && inNounPhrase(form) && !alsoPronoun(form));
  const articlesOrPronouns = ruleForms.filter((form) => articleLike(form) && share(nextNominal, form) >= 0.5 && !articles.includes(form));
  // Adjectives that, after an article, are followed by a noun: "en gammel mann", though "gammel" alone often ends a
  // sentence ("han er gammel").
  const beforeNoun = forms.filter(
    (form) => classShare(form, 'ADJ') >= 0.8 && (afterArticle.get(form) ?? 0) >= 2 && (afterArticleNoun.get(form) ?? 0) / (afterArticle.get(form) ?? 1) >= 0.6,
  );
  const degree = ruleForms.filter((form) => classShare(form, 'ADV') >= 0.8 && share(nextAdjOrAdv, form) >= 0.85);
  // Infinitive markers and modal verbs: a verb comes next at least half the time, and when one does, it is almost
  // always an infinitive ("vil", "kan", "å"; "kan du" asks, with the verb later; "ville ha gjort" has a
  // participle after the infinitive ha).
  const infinitiveBefore = ruleForms.filter(
    (form) => classShare(form, 'AUX', 'PART', 'VERB') >= 0.6 && classShare(form, 'ADP') < 0.2 && share(verbNext, form) >= 0.5 && (infinitiveNext.get(form) ?? 0) / (verbNext.get(form) ?? 1) >= 0.8,
  );
  const markers = new Set(infinitiveBefore);
  const betweenWords = [...new Set([...between].filter(([pair, n]) => n >= 3 && markers.has(pair.split(' ')[0]!)).map(([pair]) => pair.split(' ')[1]!))];
  // Prepositions: tagged so at least half the time, followed by what a preposition takes, and not only inside names
  // ("Bank of America" in Spanish text). Norwegian tags "tilbake" and "hjemme" as prepositions without an object: to a
  // reader they are adverbs.
  const prepositions = forms.filter(
    (form) => classShare(form, 'ADP') >= 0.5 && share(nextNominal, form) >= 0.4 && share(amidForeign, form) < 0.3 && !form.includes('.'),
  );
  const adverbs = forms.filter((form) => classShare(form, 'ADV') >= 0.6).slice(0, 40);
  const grammar = [...new Set([...forms.filter((form) => classShare(form, ...CLOSED) >= 0.6), ...adverbs])];
  const personal = forms.filter((form) => share(asPersonal, form) >= 0.5);
  const reflexiveForms = [...reflexive].filter(([form, n]) => n >= MIN && share(reflexive, form) >= 0.5).sort((a, b) => b[1] - a[1]).map(([form]) => form);
  const personForms = [...otherPersons].filter(([form, n]) => n >= MIN && share(otherPersons, form) >= 0.25).map(([form]) => form);
  const negationForms = [...negation].filter(([form, n]) => n >= MIN && share(negation, form) >= 0.5).map(([form]) => form);
  const pronounForms = [...pronounUses].filter(([form, n]) => n >= MIN && n / (count.get(form) ?? n) >= 0.6 && !possessive.has(form)).map(([form]) => form);
  const subjectForms = [...subjectPronoun].filter(([form, n]) => n >= MIN && n / (count.get(form) ?? n) >= 0.6).map(([form]) => form);
  const conjunctions = forms.filter((form) => classShare(form, 'SCONJ', 'CCONJ') >= 0.6);
  const bareInfinitiveVerbs = [...verbUses].filter(([lemma, n]) => n >= MIN_VERB_USES && (bareInfinitive.get(lemma) ?? 0) / n >= 0.4).map(([lemma]) => lemma);
  // Words after which a noun or a verb comes, and nearly always the one: what tells a spelling that may be either.
  const nounOrVerbAfter = (form: string) => (nextNoun.get(form) ?? 0) + (nextVerbHere.get(form) ?? 0);
  const classAfter = (map: Map<string, number>) =>
    ruleForms.filter((form) => nounOrVerbAfter(form) >= MIN_RULE && (map.get(form) ?? 0) / nounOrVerbAfter(form) >= CLASS_AFTER);
  // An article that is also a pronoun ("la", "los": "los pide", asks for them) and a joined word ("al", "del": "al
  // llegar") say nothing by themselves: their own rules read the word after them.
  const ownRule = new Set([...articlesOrPronouns, ...joinedWords.map((entry) => entry.split('=')[0]!)]);
  const nounAfter = classAfter(nextNoun).filter((form) => !ownRule.has(form));
  // Subject pronouns are left to their own rule, which reads where they stand ("Hun lytter", but "sa han glad").
  const verbAfter = classAfter(nextVerbHere).filter((form) => !subjectForms.includes(form) && !ownRule.has(form));
  const common = [...lemmas].filter(([, n]) => n >= MIN).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([lemma]) => lemma);
  const grammarSet = new Set(grammar);
  const contentUses = (form: string) => [...Object.keys(MOSTLY_LISTS), 'ADV'].reduce((sum, upos) => sum + (byClass.get(form)?.get(upos) ?? 0), 0);
  const mostly = (upos: string) =>
    forms.filter((form) => !grammarSet.has(form) && contentUses(form) >= MIN && (byClass.get(form)?.get(upos) ?? 0) / contentUses(form) >= MOSTLY);
  return {
    prepositions,
    articles,
    'articles-or-pronouns': articlesOrPronouns,
    'before-noun': beforeNoun,
    degree,
    'infinitive-before': infinitiveBefore,
    between: betweenWords,
    joined: joinedWords,
    grammar,
    personal,
    common,
    // The other persons with their subject pronoun: "meg=jeg" stands for "seg" only in a clause whose subject is "jeg".
    reflexive: [
      ...reflexiveForms,
      ...personForms.filter((form) => !reflexiveForms.includes(form)).map((form) => {
        const subject = [...(subjects.get(personOf.get(form) ?? '') ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0];
        return subject ? `${form}=${subject}` : form;
      }),
    ],
    negation: negationForms,
    'bare-infinitive': bareInfinitiveVerbs,
    subject: subjectForms,
    conjunctions,
    'noun-after': nounAfter,
    'verb-after': verbAfter,
    pronouns: pronounForms,
    ...Object.fromEntries(Object.entries(MOSTLY_LISTS).map(([upos, name]) => [name, mostly(upos)])),
  };
}

function main(): void {
  const [language, ...files] = process.argv.slice(2);
  if (!language || files.length === 0) throw new Error('usage: build-grammar-words <lang> <.conllu files...>');
  const lists = build(language, files);
  for (const [name, words] of Object.entries(ADD[language] ?? {})) lists[name] = [...new Set([...(lists[name] ?? []), ...words])];
  // The reflexive pronouns of a language with verb facts are written there, chosen by hand (src/text/verbs.ts): the
  // counted ones mixed in subjects and emphatic pronouns ("usted", "lui-même") and missed some ("te"; Swedish had none).
  const reflexive = reflexiveListLine(language);
  if (reflexive) lists.reflexive = reflexive;
  mkdirSync('src/text/grammar', { recursive: true });
  const out = `src/text/grammar/${language}.txt`;
  writeFileSync(out, Object.entries(lists).map(([name, words]) => `${name}: ${words.join(' ')}\n`).join(''));
  console.log(`${out}: ${Object.entries(lists).map(([name, words]) => `${name} ${words.length}`).join(', ')}`);
}

main();
