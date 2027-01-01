/**
 * Norwegian is built with `--reviewed tools/expressions-nb-reviewed.json` (see below), and both languages with
 * `--usage tools/expression-usage-<lang>.json`.
 *
 * Writes src/phrases/expressions/expressions-<lang>.txt: the fixed expressions of several words that English Wiktionary has an
 * entry for ("a través de", "sin embargo", "de repente"), each with its first definitions, one "expression<TAB>definition"
 * a line. A word read inside one is that expression's word there (Ane, 10 Dec: Practice asked "través" in "a través
 * del vidrio" as "bend, turn"; the expression means "through").
 *
 *   curl -s https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl | node tools/build-expressions.mjs es
 *   curl -s 'https://kaikki.org/dictionary/Norwegian%20Bokm%C3%A5l/kaikki.org-dictionary-NorwegianBokm%C3%A5l.jsonl' | node tools/build-expressions.mjs nb
 *
 * The entries come from the Wiktextract export of English Wiktionary (https://kaikki.org), credited in
 * public/forms/NOTICE.txt. Kept: entries of two to four words, written in lower case (a name is not an expression),
 * with a definition that is not only a form of another entry. Words made of grammar words alone ("a la", "de la") are
 * left out: they are read word by word far more often than as the expression. A question word written as two of them
 * ("por que", "o que", "por qué") is kept (see questionWord). So are compound nouns, verbs and
 * adjectives without a grammar word in them (see below).
 */
import { createInterface } from 'node:readline';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { ALONE, shownExpression, withUsage } from './expression-usage.mjs';

const language = process.argv[2];
/**
 * `--more <file.json>`, as often as wanted: expressions from other sources, { "se seg for": ["look where one is going"] }
 * (see below). Where two give the same expression, the one given first wins.
 */
const moreFiles = process.argv.flatMap((arg, i) => (process.argv[i - 1] === '--more' ? [{ file: arg, machine: false }] : process.argv[i - 1] === '--machine' ? [{ file: arg, machine: true }] : []));
/**
 * `--machine <file.json>` is as `--more`, for definitions a machine translated (tools/translate-glosses.mjs): they are
 * written with "~ " before them, so that the app prefers the expression's part of its sentence's translation where it
 * has one (src/app/expression-meaning.ts).
 */
if (!language) throw new Error('Give the language code, e.g. es');

/** Grammar words of each language: an expression of these alone is left out (see above). */
const GRAMMAR = {
  es: 'a al ante bajo con contra de del desde durante e el ella ellas ellos en entre era es esa ese eso esta este esto fue ha hacia hasta la las le les lo los me mi mis muy ni no nos o os para pero por que qué se sea según si sí sin sino so sobre son su sus te tras tu tú tus u un una uno unos unas y ya yo',
  fr: 'à au aux avec ce ces cette de des du elle elles en est et il ils je la le les leur leurs lui ma mais me mes moi mon ne ni nous on ou où par pas pour qu que qui sa sans se ses si son sur ta te tes toi ton tu un une vous y',
  it: 'a ad al alla alle agli ai allo che chi ci con da dal dalla dei del della delle di e è ed gli i il in la le lo ma mi ne nel nella non o per se si su sul sulla ti tra fra tu un una uno vi',
  pt: 'a à ao aos as às com da das de do dos e é em ela ele eles elas me na nas no nos o os ou para pela pelo por que se sem seu sua te um uma',
  de: 'am an auf aus bei das dem den der des die du ein eine einem einen einer es für im in ist mit nach nicht oder sich sie so um und von vor zu zum zur',
  nb: 'av bare de den denne der deres det dette du ei eller en et etter for fra han hans har hun i ikke jeg kan med meg men min mitt mot ned noe noen når og om opp over på seg sin sitt skal som til ut ved vi å',
  // Languages with no counted list (their treebanks are too small or under a non-commercial licence): their commonest
  // postpositions, particles, conjunctions and pronouns, by hand (14 Dec 2026).
  hi: 'का की के को में से पर ने और या भी तो ही है हैं था थी थे हो यह वह ये वे मैं तुम आप हम उस इस उन इन कि जो न नहीं एक',
  ar: 'في من إلى على عن مع و أو ثم ف ب ل ك أن إن لا ما لم لن قد هو هي هم أنا أنت نحن هذا هذه ذلك تلك الذي التي',
  vi: 'của và là có không thì mà cho với ở trong trên dưới ra vào đã đang sẽ được bị này kia đó ấy những các một tôi bạn anh chị em nó họ chúng ta',
  th: 'ที่ และ ของ ใน ก็ จะ ได้ ไม่ เป็น มี ให้ ว่า กับ แต่ หรือ จาก ไป มา อยู่ แล้ว นี้ นั้น ฉัน เขา เธอ เรา คุณ มัน',
};
/**
 * A language without a hand list above uses its counted lists (src/text/grammar/<lang>.txt, built from UD by
 * tools/build-grammar-words.ts): its grammar words, and its personal words as PERSONAL below.
 */
const grammar = GRAMMAR[language] ? new Set(GRAMMAR[language].split(' ')) : grammarListOf('grammar');

/** Articles, possessives and personal pronouns: an exclamation with one in it ("la vache", "sa mère", "a lei") is far more often its words. */
const PERSONAL = {
  es: 'el la los las lo un una mi mis tu tus su sus me te se le les nos os él ella ellos ellas yo tú usted',
  fr: 'le la les un une mon ma mes ton ta tes son sa ses me te se lui leur nous vous il elle ils elles je tu moi toi',
  it: 'il lo la i gli le un una mio mia miei mie tuo tua suo sua suoi sue mi ti si ci vi lui lei loro io tu',
  pt: 'o a os as um uma meu minha teu tua seu sua me te se lhe nos vos ele ela eles elas eu tu',
  de: 'der die das den dem des ein eine einen einem einer mein dein sein ihr unser euer ich du er sie es wir',
  nb: 'den det de en ei et min mi mitt mine din di ditt dine sin si sitt sine hans hennes jeg du han hun vi dere meg deg ham henne oss',
  hi: 'मैं तुम आप हम वह वे यह ये मेरा मेरी मेरे तेरा तुम्हारा उसका उसकी उसके हमारा अपना अपनी अपने',
  ar: 'أنا أنت أنتِ هو هي نحن هم أنتم',
  vi: 'tôi bạn anh chị em nó họ chúng ta mình ông bà cô',
  th: 'ฉัน ผม เขา เธอ เรา คุณ มัน ของฉัน ของเขา',
};
const personal = PERSONAL[language] ? new Set(PERSONAL[language].split(' ')) : grammarListOf('personal');

/**
 * Expressions met often in books whose first definitions are not what the words usually mean there, found by reading
 * the starter books through the list (10 and 11 Dec 2026): "de la casa" is "of the house" far more often than "house
 * (offered as a speciality)", and "il y a" "there is" more often than "ago".
 */
const LEFT_OUT = {
  // "por lo que" is far more often "so, which is why" than its page's "why".
  es: ['de la casa', 'detrás de la puerta', 'de hierro', 'de la mano', 'por lo que'],
  fr: ['à pleurer', 'à table', 'il y a', 'à terre'],
  it: ['a lei', 'alla fine', 'era ora', 'di fianco'],
  // Read in the Norwegian starter book (11 Dec 2026): "Kaka var til bryllupet" (for the wedding), "Da Ørn kom igjen
  // dagen etter" (came again), not "to exist" and "come on!".
  nb: ['være til', 'kom igjen'],
  // English (25 Dec 2026): "had a few great shots" is a few, and "the couple married in June" is no "join a family".
  // From "my friend" on, read as their own words where they were met in 13,500 sentences, most of them only once (27 Dec 2026): "leave eggs on", "my friend" (a lawyer's word for another).
  en: ['have a few', 'have a couple', 'marry in', 'my friend', 'blow on', 'burn in', 'snow in', 'pipe in', 'bake out', 'bite it', 'bust out', 'egg on', 'pack in', 'get the bird', 'to heel', 'freeze over', 'nice and'],
  // Ukrainian (24 Dec 2026): two greetings of a dialect, spelled so (добрий вечір and добрий день are the common ones).
  uk: ['добри вечур', 'добри день'],
  // Indonesian (24 Dec 2026): Balinese and Manado sayings, and "arah jam" for arah jarum jam (clockwise).
  id: ['arah jam', 'agama rahmat', 'ala ayuning dewasa', 'menurut ngana', 'tegak senjata', 'depan senjata'],
};
const leftOut = new Set(LEFT_OUT[language] ?? []);

/**
 * Languages whose entries also give expressions as short bold examples under a word's sense, with their translation:
 * Norwegian å has "for å — in order to", lenge "for lenge siden — a long time ago". Such an example of two to four
 * words, in lower case and with no sentence mark, not a quotation and not a phrase that shows one word in bold ("en
 * lys idé"), is kept as an expression with that translation.
 */
const EXAMPLE_EXPRESSIONS = new Set(['nb']);

/**
 * Expressions English Wiktionary has no entry or example for, though readers meet them on the first pages of the
 * starter books and their words alone mislead (Ane, 11 Dec 2026: "ikke … lenger" showed "langt: far", "ba om
 * unnskyldning" showed om as "around"). Written here, not taken from Wiktionary.
 */
const OUR_OWN = {
  // "ikke * lenger": any words may stand between, "ikke sulten lenger" (not hungry anymore).
  // "være lei seg" is the commonest expression of the Norwegian starter (9 times), and in neither dictionary.
  // Wiktionary gives "có thể" only as "possibly" and "không thể" as "impossible", though they are mostly can and cannot.
  vi: { 'có thể': 'can, may; possibly', 'không thể': 'cannot; impossible' },
  nb: { 'være lei seg': 'to be sorry, to be sad', 'ikke lenger': 'no longer, not anymore', 'ikke * lenger': 'no longer, not anymore', 'be om': 'to ask for', 'redd for': 'afraid of' },
};
/** A word in lower case, or in a script without capitals (Arabic, Devanagari, Thai: \p{Lo}). */
const WORD = /^[\p{Ll}\p{Lo}\p{M}'’-]+$/u;
/** Word classes of expressions that work as one word whatever their words: kept even without a grammar word in them. */
/** A verb's dictionary form with its reflexive pronoun joined (as src/phrases/expressions.ts REFLEXIVE_VERB reads it). */
const JOINED_REFLEXIVE = { es: /^.+[aeií]rse$/u, it: /^.+rsi$/u, pt: /^.+r-se$/u };
/** How each language's dictionary writes a reflexive verb expression ("se rendre compte", "darse cuenta", "rendersi conto"). */
const REFLEXIVE_NAME = {
  fr: (words) => `se ${words.join(' ')}`,
  es: ([verb, ...rest]) => [`${verb}se`, ...rest].join(' '),
  it: ([verb, ...rest]) => [`${verb.slice(0, -1)}si`, ...rest].join(' '),
  pt: ([verb, ...rest]) => [`${verb}-se`, ...rest].join(' '),
};
/**
 * Languages whose exclamations ("voi sentään", oh dear; "coś podobnego", you don't say) are found only where they stand
 * alone, as ALONE marks them (tools/expression-usage.mjs): inside a sentence their words are nearly always meant one
 * by one ("lausahduksen voi sentään rajata", one can at least limit the remark; "coś podobnego proponuję", I suggest
 * something similar). So is an expression whose definition is an exclamation: Russian "как можно" is "it is
 * impossible!" alone, "as … as possible" in "как можно раньше". Read on held-out treebank text, 14 Dec 2026. The other languages count each expression's uses
 * instead (--usage) or were read through by hand.
 */
const EXCLAMATIONS_ALONE = new Set(['id', 'uk', 'sv', 'da', 'nl', 'ru', 'pl', 'fi', 'tr', 'hi', 'vi', 'ar', 'th', 'en']);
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
/** A definition without its explanations in brackets ("to oversleep (to sleep for longer than intended...)" is "to oversleep"). */
function withoutExplanation(gloss) {
  let text = gloss.replace(/^\^\s*/u, '');
  for (let before = ''; before !== text; ) [before, text] = [text, text.replace(/\s*\([^()]*\)/gu, '')];
  return text.replace(/[()]/gu, '').trim();
}

function definitionOf(entry, fits = () => true) {
  const kept = [];
  for (const sense of entry.senses ?? []) {
    if (!fits(sense)) continue;
    const gloss = sense.glosses?.[0]?.trim().replace(/\s+/g, ' ').replace(/^\^\s*/u, '');
    if (gloss && POINTER.test(gloss)) return null;
    const tags = sense.tags ?? [];
    if (sense.form_of || sense.alt_of || tags.some((tag) => tag === 'form-of' || tag === 'alt-of' || tag === 'misspelling' || UNFIT.has(tag))) continue;
    if (gloss && kept.length < MAX_DEFINITIONS && !kept.includes(gloss)) kept.push(gloss);
  }
  // Two senses may share wordings ("mọi người": everybody; everyone, then everybody; everyone; guys): each once.
  const joined = [...new Set(kept.join('; ').split('; '))].join('; ');
  if (joined.length <= MAX_DEFINITION) return joined || null;
  // Too long with every definition whole: each without its explanations in brackets, so a second definition is not
  // lost to the first's length ("quedarse dormido" was only "to oversleep (to sleep
  // for longer than intended...)", never "to fall asleep", its usual sense).
  // One that says no more than an earlier one is left out ("why, what for; why" is "why, what for").
  const bare = [...new Set(kept.filter((gloss) => !/^synonym of /iu.test(gloss)).map(withoutExplanation))];
  const short = bare.filter((gloss, i) => !bare.slice(0, i).some((earlier) => earlier.split(/,\s*/u).includes(gloss))).join('; ');
  if (short.length <= MAX_DEFINITION) return short;
  if (kept[0] && kept[0].length <= MAX_DEFINITION) return kept[0];
  // A first definition too long alone ("i.e., in other words, that is, that is to say, namely, meaning...") gives its
  // first two wordings: "es decir" was left out of the list for it.
  const first = kept[0] ? withoutExplanation(kept[0]).split(', ').slice(0, 2).join(', ') : '';
  return first && first.length <= MAX_DEFINITION ? first : null;
}

/**
 * The definition of an entry of grammar words alone that is a question word ("por que": "why, what for, for what
 * reason"; "o que": "what"; "por qué"): its first definition is an English question word, and the senses kept are
 * those before the page's pointer to the words' plain use. Null for any other entry. Such entries were left out
 * with "a la" and "de la", so Portuguese "Por que você foi?" was read as "by" and "that" (language readiness, 14 Dec).
 */
/** A definition that is an English question word, alone or before others ("why, for what reason"; not "what if"). */
const QUESTION_WORD = /^(?:why|what|who|whom|which|where|when|how)(?:$|[,;])/u;

function questionWord(entry, words) {
  if (!['adv', 'pron', 'det'].includes(entry.pos) || !words.every((word) => grammar.has(word)) || leftOut.has(words.join(' '))) return null;
  const senses = entry.senses ?? [];
  // A pronoun only where the dictionary says it asks: "lo que" and "ce que" are "what" as often as "that which".
  if (!QUESTION_WORD.test(senses[0]?.glosses?.[0] ?? '')) return null;
  if (entry.pos !== 'adv' && !(senses[0].tags ?? []).includes('interrogative')) return null;
  const pointer = senses.findIndex((sense) => POINTER.test(sense.glosses?.[0] ?? ''));
  return definitionOf({ senses: pointer < 0 ? senses : senses.slice(0, pointer) });
}

/**
 * Languages whose words of several syllables are written with spaces ("có thể", "cán bộ"): such a word that is also a
 * noun, verb or adjective is left out of the list. The app already reads it as one word (src/text/vietnamese-words.ts)
 * and looks up all its senses; the list would pin its adverb or pronoun sense first ("có thể" possibly for "can",
 * "cán bộ" "you, a government employee" for "official"; Vietnamese held-out treebank text, 14 Dec 2026).
 */
const SYLLABLE_WORDS = new Set(['vi']);
const CONTENT_CLASSES = new Set(['noun', 'verb', 'adj']);
const contentWords = new Set();
const found = new Map();
/** Expressions given as a sense's short example (EXAMPLE_EXPRESSIONS), with the example's translation. */
const examples = new Map();

/** The entry's short bold examples that are expressions (see EXAMPLE_EXPRESSIONS). */
function exampleExpressions(entry) {
  const kept = [];
  for (const sense of entry.senses ?? []) {
    for (const example of sense.examples ?? []) {
      const text = example.text?.trim() ?? '';
      const english = (example.english ?? example.translation ?? '').trim().replace(/\s+/g, ' ');
      const words = text.split(' ');
      if (!english || english.length > MAX_DEFINITION || words.length < 2 || words.length > 4 || !words.every((word) => WORD.test(word))) continue;
      if (!words.includes(entry.word) || example.ref || example.type === 'quotation') continue;
      // A word shown in a phrase ("en lys idé", lys in bold) is an example of that word, not an expression.
      const bold = example.bold_text_offsets;
      if (bold && !(bold.length === 1 && bold[0][0] === 0 && bold[0][1] === text.length)) continue;
      kept.push([words.join(' '), english.split(';')[0].trim()]);
    }
  }
  return kept;
}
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
  if (EXAMPLE_EXPRESSIONS.has(language)) for (const [expression, english] of exampleExpressions(entry)) if (!examples.has(expression)) examples.set(expression, english);
  // German writes its nouns with a capital ("zum Beispiel"): only the first word must be in lower case there.
  const words = (entry.word ?? '').split(' ').map((word, i) => (language === 'de' && i > 0 ? word.toLowerCase() : word));
  if (words.length < 2 || words.length > 4 || !words.every((word) => WORD.test(word))) continue;
  const expression = words.join(' ');
  // A question word written as two grammar words ("por que": why, "o que": what) is the expression: its senses that
  // ask, which come first on its page. Its other uses ("por que" as "by which") are rarer than the question.
  const question = questionWord(entry, words);
  if (question) {
    if (!found.has(expression)) found.set(expression, question);
    continue;
  }
  // An elided article or pronoun ("l'", "d'", "dell'") is a grammar word: "de l'" is no expression.
  if (words.every((word) => grammar.has(word) || /['’]$/u.test(word))) continue;
  if (SYLLABLE_WORDS.has(language) && CONTENT_CLASSES.has(entry.pos)) contentWords.add(expression);
  // A compound noun ("la vida" has "the game (prostitution)") is read as its words far more often than as the noun.
  if (entry.pos === 'noun') continue;
  if ((entry.pos === 'intj' || entry.pos === 'phrase') && words.some((word) => personal.has(word))) continue;
  if (leftOut.has(words.join(' '))) continue;
  // A verb expression whose page gives its reflexive senses under it ("rendre compte", "(reflexive) to realize"): the
  // reflexive ones make an expression of their own, as the dictionary of a language writes it ("se rendre compte").
  const reflexive = (sense) => (sense.tags ?? []).includes('reflexive');
  const reflexiveName = REFLEXIVE_NAME[language];
  const alreadyReflexive = words[0] === 'se' || words[0].startsWith("s'") || JOINED_REFLEXIVE[language]?.test(words[0]);
  const splits = entry.pos === 'verb' && reflexiveName && !alreadyReflexive && (entry.senses ?? []).some(reflexive);
  if (splits) {
    const own = definitionOf(entry, reflexive);
    const name = reflexiveName(words);
    if (own && !found.has(name) && !plain.has(name)) found.set(name, own);
  }
  // A compound noun, verb or adjective without a grammar word in it ("agujero negro") reads well word by word, and
  // would make the file several times larger; one with a grammar word ("dar la vuelta", "tener que") is kept.
  // A reflexive verb written with its pronoun joined ("darse cuenta", "rendersi conto") has one too: the pronoun.
  if (!PHRASE_CLASSES.has(entry.pos) && !words.some((word) => grammar.has(word) || JOINED_REFLEXIVE[language]?.test(word))) continue;
  // Where every sense is reflexive, Wiktionary often means "also reflexive": the expression stays as written too.
  const mixed = splits && !(entry.senses ?? []).every(reflexive);
  const definition = definitionOf(entry, mixed ? (sense) => !reflexive(sense) : undefined);
  if (definition === null && (entry.senses ?? []).some((sense) => POINTER.test(sense.glosses?.[0] ?? ''))) {
    plain.add(expression);
    found.delete(expression);
  }
  if (definition && !found.has(expression) && !plain.has(expression)) found.set(expression, (entry.pos === 'intj' || /!$/u.test(definition)) && EXCLAMATIONS_ALONE.has(language) ? `${ALONE}${definition}` : definition);
}
for (const expression of contentWords) found.delete(expression);
for (const [expression, definition] of examples) if (!found.has(expression) && !plain.has(expression)) found.set(expression, definition);
for (const [expression, definition] of moreExpressions()) if (!found.has(expression) && !plain.has(expression)) found.set(expression, definition);
for (const [expression, definition] of Object.entries(OUR_OWN[language] ?? {})) found.set(expression, definition);
/**
 * A language's own file of expressions written for HiLight (tools/expressions-own-<lang>.txt), where it has one. And
 * the verbs with the preposition they take and reflexive verbs from Wiktionary's senses
 * (tools/wiktionary-verb-pairs.mjs), where an expression of their words is not listed already.
 */
for (const file of [`tools/expressions-own-${language}.txt`, `tools/verb-pairs-${language}.txt`].filter(existsSync)) {
  const pairs = file.includes('verb-pairs');
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const [expression, definition] = line.split('\t');
    if (!expression || !definition || expression.startsWith('#') || (pairs && found.has(expression.trim()))) continue;
    found.set(expression.trim(), definition.trim());
  }
}
/**
 * A spelling that Wiktionary gives only as a form of another ("के मुताबिक: nuqtaless form of के मुताबिक़", "trầu quơ:
 * Bình Định form of trời ơi") takes that one's definition, where the list has it; otherwise it is left out (14 Dec).
 */
for (const [expression, definition] of found) {
  const target = /(?:^|\s)form of (\S[^(“]*?)\s*(?:\(|$)/u.exec(definition.replace(/^\^\s*/u, ''))?.[1];
  if (!target) continue;
  const own = found.get(target);
  if (own && !/(?:^|\s)form of /u.test(own)) found.set(expression, own);
  else found.delete(expression);
}
/**
 * An expression that Wiktionary defines only as a synonym of another ("a seguito di: synonym of in seguito a") tells a
 * reader nothing: it takes that one's definition, where the list has one of its own (17 Dec, Italian check). One the
 * list lacks keeps the pointer, which at least names an expression to look up.
 */
const SYNONYM_ONLY = /^(\^\s*)?synonym of (.+?)\.?$/iu;
for (const [expression, definition] of found) {
  const [, alone = '', target = ''] = SYNONYM_ONLY.exec(definition) ?? [];
  const own = target && found.get(target);
  if (own && !SYNONYM_ONLY.test(own)) found.set(expression, alone + own.replace(/^\^\s*/u, ''));
}

/**
 * Expressions from another dictionary, given with --more as JSON, each with its definitions in English: for Norwegian,
 * Bokmålsordboka's (tools/ordbok-expressions.mjs, translated by tools/translate-glosses.mjs), which has about 9,000
 * where English Wiktionary has 800. They are written as that dictionary writes them, and read here into the forms the
 * app matches (src/phrases/expressions.ts):
 * - alternatives in brackets give one expression each: "[glatt|sleip] som en ål" is "glatt som en ål" and "sleip som
 *   en ål";
 * - "noe", "noen" and "ens" stand for any words (something, someone, someone's), written "*": "være glad i noen" is
 *   "være glad i *", found in "var så glad i ham". One at the start is left off; one at the end means the expression
 *   takes an object; any words inside need three words of the expression's own around them; one ending in a
 *   preposition with nothing after it takes no object there, written "#" at its end;
 * - "seg" stands for the reflexive in any person, as the app reads it ("være lei seg" in "er lei meg").
 * Kept as the Wiktionary ones are (see above): two to six words, at least two of them the expression's own, and a
 * grammar word or "seg" among them, unless the expression is in a word class that works as one word.
 */
function* moreExpressions() {
  const PLACEHOLDER = new Set(['noe', 'noen', 'ens']);
  const prepositions = grammarListOf('prepositions');
  const entries = moreFiles.flatMap(({ file, machine }) => Object.entries(JSON.parse(readFileSync(file, 'utf8'))).map(([written, glosses]) => [written, glosses, machine]));
  for (const [written, glosses, machine] of entries) {
    // What a construction takes is said by its "*", not again in its definition: "få lov til noe" is "be allowed to",
    // not "be allowed to something".
    const takes = /\s(?:noe|noen)$/u.test(written);
    const definition = glosses.slice(0, MAX_DEFINITIONS).map((gloss) => (takes ? gloss.replace(/\s+(?:something|someone|somebody|anything|anyone)$/u, '') : gloss)).join('; ');
    const short = definition.length <= MAX_DEFINITION ? definition : glosses[0];
    if (!short || short.length > MAX_DEFINITION) continue;
    const shown = machine ? `~ ${short}` : short;
    for (const variant of alternatives(written)) {
      const words = variant.split(' ').map((word) => (PLACEHOLDER.has(word) ? '*' : word));
      while (words[0] === '*') words.shift();
      // One "*" at the end says that the expression takes an object ("be noen om noe": be om *): it is found only with
      // a word after it, so "ba om unnskyldning" is "be om", but not "Hun ba om." with nothing asked for.
      while (words.at(-1) === '*' && words.at(-2) === '*') words.pop();
      const own = words.filter((word) => word !== '*');
      if (own.length < 2 || words.length > 6 || !own.every((word) => WORD.test(word))) continue;
      // Any words inside, with only two words of its own, finds far more than the expression: "være noe i" (be right
      // to a degree) matched "var vanskelig å klatre i", "ha noe på" matched "hadde stått og sett på".
      if (own.length < 3 && words.slice(0, -1).includes('*')) continue;
      // Written with nothing after a preposition at its end, the expression takes no object there ("være på", be awake
      // and engaged; "gå på", get started): "#" says so, and it is not found before one ("var på stranden").
      if (words.at(-1) !== '*' && prepositions.has(words.at(-1))) words.push('#');
      if (own.every((word) => grammar.has(word)) || leftOut.has(words.join(' '))) continue;
      if (!own.some((word) => grammar.has(word) || word === 'seg') && !words.includes('*')) continue;
      yield [words.join(' '), shown];
      // What a preposition takes may stand before it, the preposition last in its clause: "det hun lengtet etter",
      // "det du ba meg om". So "lengte etter *" is also "lengte etter #".
      if (words.at(-1) === '*' && prepositions.has(words.at(-2)) && own.length >= 2) yield [[...words.slice(0, -1), '#'].join(' '), shown];
    }
  }
}

/** A list of the language's counted grammar words (src/text/grammar/<lang>.txt), empty when it has none. */
function grammarListOf(name) {
  try {
    const line = readFileSync(`src/text/grammar/${language}.txt`, 'utf8').split('\n').find((l) => l.startsWith(`${name}:`)) ?? '';
    return new Set(line.slice(name.length + 1).trim().split(' ').filter(Boolean));
  } catch {
    return new Set();
  }
}

/** The expressions a written one with alternatives in brackets stands for ("[få|lage] i stand": få i stand, lage i stand). */
function alternatives(written) {
  const match = /\[([^\]]+)\]/u.exec(written);
  if (!match) return [written.replace(/\s+/gu, ' ').trim()];
  return match[1].split('|').flatMap((choice) => alternatives(written.slice(0, match.index) + choice + written.slice(match.index + match[0].length)));
}

/**
 * `--reviewed <file.json>`: definitions written by hand over machine ones, by the expression as the file writes it
 * ({ "akke seg": ["to moan; to complain"] }). Norwegian: tools/expressions-nb-reviewed.json, the 8,289 machine
 * translations of Bokmålsordboka's explanations rewritten in plain English from the Norwegian (12 Dec 2026).
 */
const reviewedFile = process.argv.find((_, i) => process.argv[i - 1] === '--reviewed');
if (reviewedFile) {
  for (const [expression, [gloss]] of Object.entries(JSON.parse(readFileSync(reviewedFile, 'utf8')))) {
    if (found.has(expression) && gloss) found.set(expression, gloss);
  }
}
/**
 * `--usage <file.json>`: how often each expression's words are meant as the expression in real text, and better first
 * definitions (tools/expression-usage.mjs, tools/expression-usage-<lang>.json). Applied last, over reviewed ones.
 */
/** How many of the commonest words `--common` takes. */
const COMMON_WORDS = 2000;
const usageFile = process.argv.find((_, i) => process.argv[i - 1] === '--usage');
if (usageFile) {
  const usage = JSON.parse(readFileSync(usageFile, 'utf8'));
  for (const [expression, definition] of found) found.set(expression, withUsage(definition, usage[shownExpression(expression)]));
  /**
   * `--common <ranks.txt>` (with --usage): an expression whose uses nobody read, made only of the language's 2,000
   * commonest words, is found only where it stands alone (ALONE). Such words stand together all the time, and the
   * dictionary's idiom is then seldom what they mean: on held-out English, "pass by" a player, "inside the box",
   * "every other day", "in the event that" (14 Dec 2026). The ranks are a wordfreq list (tools/wordfreq-ranks.py).
   */
  const ranksFile = process.argv.find((_, i) => process.argv[i - 1] === '--common');
  if (ranksFile) {
    const common = new Set(readFileSync(ranksFile, 'utf8').split('\n').slice(0, COMMON_WORDS));
    for (const [expression, definition] of found) {
      const shown = shownExpression(expression);
      if (usage[shown] || definition.startsWith(ALONE)) continue;
      if (shown.split(' ').every((word) => common.has(word))) found.set(expression, `${ALONE}${definition}`);
    }
  }
}
const sorted = [...found].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
mkdirSync('src/phrases/expressions', { recursive: true });
/** English definitions are then written without capitals and full stops: node tools/plain-definitions.mjs. */
/** Thai definitions often end with a full stop, also where two are joined ("once upon a time."): written without. */
const written = (definition) => (language === 'th' ? definition.replace(/\.(?=;|$)/gu, '') : definition);
writeFileSync(`src/phrases/expressions/expressions-${language}.txt`, sorted.map(([expression, definition]) => `${expression}\t${written(definition)}`).join('\n') + '\n');
console.log(`${language}: ${sorted.length} expressions`);
