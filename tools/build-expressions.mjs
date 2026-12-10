/**
 * Writes src/phrases/expressions/expressions-<lang>.txt: the fixed expressions of several words that English Wiktionary has an
 * entry for ("a través de", "sin embargo", "de repente"), each with its first definitions, one "expression<TAB>definition"
 * a line. A word read inside one is that expression's word there (Ane, 10 Dec: Practice asked "través" in "a través
 * del vidrio" as "bend, turn"; the expression means "through").
 *
 *   curl -s https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl | node tools/build-expressions.mjs es
 *
 * The entries come from the Wiktextract export of English Wiktionary (https://kaikki.org), credited in
 * public/forms/NOTICE.txt. Kept: entries of two to four words, written in lower case (a name is not an expression),
 * with a definition that is not only a form of another entry. Words made of grammar words alone ("a la", "de la") are
 * left out: they are read word by word far more often than as the expression. So are compound nouns, verbs and
 * adjectives without a grammar word in them (see below).
 */
import { createInterface } from 'node:readline';
import { writeFileSync, mkdirSync } from 'node:fs';

const language = process.argv[2];
if (!language) throw new Error('Give the language code, e.g. es');

/** Grammar words of each language: an expression of these alone is left out (see above). */
const GRAMMAR = {
  es: 'a al ante bajo con contra de del desde durante e el ella ellas ellos en entre era es esa ese eso esta este esto fue ha hacia hasta la las le les lo los me mi mis muy ni no nos o os para pero por que qué se sea según si sí sin sino so sobre son su sus te tras tu tú tus u un una uno unos unas y ya yo',
  fr: 'à au aux avec ce ces cette de des du elle elles en est et il ils je la le les leur leurs lui ma mais me mes moi mon ne ni nous on ou où par pas pour qu que qui sa sans se ses si son sur ta te tes toi ton tu un une vous y',
  it: 'a ad al alla alle agli ai allo che chi ci con da dal dalla dei del della delle di e è ed gli i il in la le lo ma mi ne nel nella non o per se si su sul sulla ti tra fra tu un una uno vi',
  pt: 'a à ao aos as às com da das de do dos e é em ela ele eles elas me na nas no nos o os ou para pela pelo por que se sem seu sua te um uma',
  de: 'am an auf aus bei das dem den der des die du ein eine einem einen einer es für im in ist mit nach nicht oder sich sie so um und von vor zu zum zur',
};
const grammar = new Set((GRAMMAR[language] ?? '').split(' '));

/** Articles, possessives and personal pronouns: an exclamation with one in it ("la vache", "sa mère", "a lei") is far more often its words. */
const PERSONAL = {
  es: 'el la los las lo un una mi mis tu tus su sus me te se le les nos os él ella ellos ellas yo tú usted',
  fr: 'le la les un une mon ma mes ton ta tes son sa ses me te se lui leur nous vous il elle ils elles je tu moi toi',
  it: 'il lo la i gli le un una mio mia miei mie tuo tua suo sua suoi sue mi ti si ci vi lui lei loro io tu',
  pt: 'o a os as um uma meu minha teu tua seu sua me te se lhe nos vos ele ela eles elas eu tu',
  de: 'der die das den dem des ein eine einen einem einer mein dein sein ihr unser euer ich du er sie es wir',
};
const personal = new Set((PERSONAL[language] ?? '').split(' '));

/**
 * Expressions met often in books whose first definitions are not what the words usually mean there, found by reading
 * the starter books through the list (10 Dec 2026): "de la casa" is "of the house" far more often than "house
 * (offered as a speciality)", and "il y a" "there is" more often than "ago".
 */
const LEFT_OUT = {
  es: ['de la casa', 'detrás de la puerta', 'de hierro', 'de la mano'],
  fr: ['à pleurer', 'à table', 'il y a', 'à terre'],
  it: ['a lei', 'alla fine', 'era ora', 'di fianco'],
};
const leftOut = new Set(LEFT_OUT[language] ?? []);
const WORD = /^[\p{Ll}\p{M}'’-]+$/u;
/** Word classes of expressions that work as one word whatever their words: kept even without a grammar word in them. */
const PHRASE_CLASSES = new Set(['adv', 'prep', 'prep_phrase', 'conj', 'intj', 'phrase', 'particle', 'pron', 'det']);
/** A line that only sends the reader to the expression's words ("Used other than figuratively or idiomatically: see otra, vez"). */
const POINTER = /^used other than (?:figuratively or idiomatically|as an idiom)\b/i;
const MAX_DEFINITION = 90;

/** Labels of a meaning a reader of a book should not be shown first: slang, rude, rare or old (la vida "the game (prostitution)"). */
const UNFIT = new Set(['slang', 'vulgar', 'derogatory', 'offensive', 'euphemistic', 'humorous', 'dated', 'obsolete', 'archaic', 'rare', 'pejorative', 'informal']);
/** How many definitions are kept for each expression: il y a is "ago" first on its page, but more often "there is". */
const MAX_DEFINITIONS = 2;

/**
 * The entry's first definitions that are not only a form of another entry nor labelled as above, joined with "; ";
 * null when it has none, and for an entry whose page also gives the words' plain use ("Used other than figuratively or
 * idiomatically"): such words are read word by word as often as as the expression.
 */
function definitionOf(entry) {
  const kept = [];
  for (const sense of entry.senses ?? []) {
    const gloss = sense.glosses?.[0]?.trim().replace(/\s+/g, ' ');
    if (gloss && POINTER.test(gloss)) return null;
    const tags = sense.tags ?? [];
    if (sense.form_of || sense.alt_of || tags.some((tag) => tag === 'form-of' || tag === 'alt-of' || tag === 'misspelling' || UNFIT.has(tag))) continue;
    if (gloss && kept.length < MAX_DEFINITIONS && !kept.includes(gloss)) kept.push(gloss);
  }
  const joined = kept.join('; ');
  return joined && joined.length <= MAX_DEFINITION ? joined : (kept[0] && kept[0].length <= MAX_DEFINITION ? kept[0] : null);
}

const found = new Map();
/** Expressions one of whose entries gives the words' plain use: left out, whatever another entry of them says. */
const plain = new Set();
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  if (!line.includes(' ')) continue;
  let entry;
  try {
    entry = JSON.parse(line);
  } catch {
    continue;
  }
  if (entry.lang_code !== language || entry.pos === 'name' || entry.pos === 'proverb') continue;
  // German writes its nouns with a capital ("zum Beispiel"): only the first word must be in lower case there.
  const words = (entry.word ?? '').split(' ').map((word, i) => (language === 'de' && i > 0 ? word.toLowerCase() : word));
  if (words.length < 2 || words.length > 4 || !words.every((word) => WORD.test(word))) continue;
  const expression = words.join(' ');
  if (words.every((word) => grammar.has(word))) continue;
  // A compound noun ("la vida" has "the game (prostitution)") is read as its words far more often than as the noun.
  if (entry.pos === 'noun') continue;
  if ((entry.pos === 'intj' || entry.pos === 'phrase') && words.some((word) => personal.has(word))) continue;
  if (leftOut.has(words.join(' '))) continue;
  // A compound noun, verb or adjective without a grammar word in it ("agujero negro") reads well word by word, and
  // would make the file several times larger; one with a grammar word ("dar la vuelta", "tener que") is kept.
  if (!PHRASE_CLASSES.has(entry.pos) && !words.some((word) => grammar.has(word))) continue;
  const definition = definitionOf(entry);
  if (definition === null && (entry.senses ?? []).some((sense) => POINTER.test(sense.glosses?.[0] ?? ''))) {
    plain.add(expression);
    found.delete(expression);
  }
  if (definition && !found.has(expression) && !plain.has(expression)) found.set(expression, definition);
}

const sorted = [...found].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
mkdirSync('src/phrases/expressions', { recursive: true });
writeFileSync(`src/phrases/expressions/expressions-${language}.txt`, sorted.map(([expression, definition]) => `${expression}\t${definition}`).join('\n') + '\n');
console.log(`${language}: ${sorted.length} expressions`);
