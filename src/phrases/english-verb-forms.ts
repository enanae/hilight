/**
 * English verbs in their forms, both ways round: the form a place asks for (verbFor), and the verbs a printed word may
 * be a form of (verbsOf), by which "took place" is found as take place (expressions.ts), also while the table
 * of word forms is not on the device.
 *
 * verbFor is for a pattern's filled-in definition (pattern-filling.ts): a gap filled with a word's dictionary
 * definition ("arrive") takes the form its place asks for, so that "have just (done)" reads "have just arrived", not
 * "have just arrive" (word panel round follow-up, 17 Dec 2026). The common irregular verbs are listed; the rest follow
 * the spelling rules.
 */

/** base: [past, past participle] for the irregular verbs a short definition or a set phrase is likely to start with. */
const IRREGULAR: Record<string, readonly [string, string]> = {
  arise: ['arose', 'arisen'], be: ['was', 'been'], bear: ['bore', 'borne'], beat: ['beat', 'beaten'], become: ['became', 'become'],
  begin: ['began', 'begun'], bend: ['bent', 'bent'], bet: ['bet', 'bet'], bid: ['bid', 'bid'], bind: ['bound', 'bound'], bite: ['bit', 'bitten'],
  bleed: ['bled', 'bled'], blow: ['blew', 'blown'], break: ['broke', 'broken'], breed: ['bred', 'bred'], bring: ['brought', 'brought'],
  build: ['built', 'built'], burn: ['burnt', 'burnt'], burst: ['burst', 'burst'], buy: ['bought', 'bought'], cast: ['cast', 'cast'],
  catch: ['caught', 'caught'], choose: ['chose', 'chosen'], cling: ['clung', 'clung'], come: ['came', 'come'], cost: ['cost', 'cost'],
  creep: ['crept', 'crept'], cut: ['cut', 'cut'], deal: ['dealt', 'dealt'], dig: ['dug', 'dug'], do: ['did', 'done'], draw: ['drew', 'drawn'],
  dream: ['dreamt', 'dreamt'], drink: ['drank', 'drunk'], drive: ['drove', 'driven'], eat: ['ate', 'eaten'], fall: ['fell', 'fallen'],
  feed: ['fed', 'fed'], feel: ['felt', 'felt'], fight: ['fought', 'fought'], find: ['found', 'found'], fling: ['flung', 'flung'],
  fly: ['flew', 'flown'], forget: ['forgot', 'forgotten'], forgive: ['forgave', 'forgiven'], freeze: ['froze', 'frozen'], get: ['got', 'got'],
  give: ['gave', 'given'], go: ['went', 'gone'], grind: ['ground', 'ground'], grow: ['grew', 'grown'], hang: ['hung', 'hung'], have: ['had', 'had'],
  hear: ['heard', 'heard'], hide: ['hid', 'hidden'], hit: ['hit', 'hit'], hold: ['held', 'held'], hurt: ['hurt', 'hurt'], keep: ['kept', 'kept'],
  kneel: ['knelt', 'knelt'], know: ['knew', 'known'], lay: ['laid', 'laid'], lead: ['led', 'led'], leap: ['leapt', 'leapt'], leave: ['left', 'left'],
  lend: ['lent', 'lent'], let: ['let', 'let'], lie: ['lay', 'lain'], light: ['lit', 'lit'], lose: ['lost', 'lost'], make: ['made', 'made'],
  mean: ['meant', 'meant'], meet: ['met', 'met'], overshoot: ['overshot', 'overshot'], pay: ['paid', 'paid'], put: ['put', 'put'],
  quit: ['quit', 'quit'], read: ['read', 'read'], rid: ['rid', 'rid'], ride: ['rode', 'ridden'], ring: ['rang', 'rung'], rise: ['rose', 'risen'],
  run: ['ran', 'run'], say: ['said', 'said'], see: ['saw', 'seen'], seek: ['sought', 'sought'], sell: ['sold', 'sold'], send: ['sent', 'sent'],
  set: ['set', 'set'], shake: ['shook', 'shaken'], shed: ['shed', 'shed'], shine: ['shone', 'shone'], shoot: ['shot', 'shot'],
  show: ['showed', 'shown'], shrink: ['shrank', 'shrunk'], shut: ['shut', 'shut'], sing: ['sang', 'sung'], sink: ['sank', 'sunk'],
  sit: ['sat', 'sat'], sleep: ['slept', 'slept'], slide: ['slid', 'slid'], sling: ['slung', 'slung'], speak: ['spoke', 'spoken'],
  spend: ['spent', 'spent'], spin: ['spun', 'spun'], spit: ['spat', 'spat'], split: ['split', 'split'], spread: ['spread', 'spread'],
  spring: ['sprang', 'sprung'], stand: ['stood', 'stood'], steal: ['stole', 'stolen'], stick: ['stuck', 'stuck'], sting: ['stung', 'stung'],
  stink: ['stank', 'stunk'], strike: ['struck', 'struck'], swear: ['swore', 'sworn'], sweep: ['swept', 'swept'], swell: ['swelled', 'swollen'],
  swim: ['swam', 'swum'], swing: ['swung', 'swung'], take: ['took', 'taken'], teach: ['taught', 'taught'], tear: ['tore', 'torn'],
  tell: ['told', 'told'], think: ['thought', 'thought'], throw: ['threw', 'thrown'], tread: ['trod', 'trodden'],
  understand: ['understood', 'understood'], upset: ['upset', 'upset'], wake: ['woke', 'woken'], wear: ['wore', 'worn'], weave: ['wove', 'woven'],
  weep: ['wept', 'wept'], win: ['won', 'won'], wind: ['wound', 'wound'], wring: ['wrung', 'wrung'], write: ['wrote', 'written'],
};

const VOWEL = /[aeiouy]/;

const IRREGULAR_PARTICIPLES = new Set(Object.values(IRREGULAR).map(([, participle]) => participle));
/** Words in -ed that are no participle. */
const NOT_IN_ED = new Set(['need', 'feed', 'speed', 'seed', 'weed', 'indeed', 'hundred', 'bed', 'red', 'exceed', 'proceed', 'succeed']);

/** Whether the word is the dictionary form of an irregular verb of the list. */
export const isIrregularBase = (word: string): boolean => Object.hasOwn(IRREGULAR, word);

/** Whether the word can be a verb's participle, as far as its spelling tells: "eaten", "planned". */
export const isParticiple = (word: string): boolean => IRREGULAR_PARTICIPLES.has(word) || (/..ed$/.test(word) && !NOT_IN_ED.has(word));

/** A short regular verb that doubles its last letter: stop, plan, drop (one vowel before one consonant, not w, x, y; the u of "quit" is no vowel). */
function doubles(base: string): boolean {
  return /^[^aeiou]*(?:qu)?[aeiou][bcdfgklmnprstvz]$/.test(base);
}

function regularPast(base: string): string {
  if (base.endsWith('e')) return `${base}d`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ied`;
  if (doubles(base)) return `${base}${base.at(-1)}ed`;
  return `${base}ed`;
}

function ing(base: string): string {
  if (base === 'be' || base === 'see' || base.endsWith('ee')) return `${base}ing`;
  if (base.endsWith('ie')) return `${base.slice(0, -2)}ying`;
  if (base.endsWith('e') && base.length > 2) return `${base.slice(0, -1)}ing`;
  if (doubles(base)) return `${base}${base.at(-1)}ing`;
  return `${base}ing`;
}

function third(base: string): string {
  if (base === 'be') return 'is';
  if (base === 'have') return 'has';
  if (/(s|sh|ch|x|z|o)$/.test(base)) return `${base}es`;
  if (/[^aeiou]y$/.test(base)) return `${base.slice(0, -1)}ies`;
  return `${base}s`;
}

export type VerbPlace = 'do' | 'does' | 'doing' | 'done' | 'did';

/**
 * The words with their first word, an English verb in its dictionary form, put in the form `place` asks for: "arrive"
 * as "done" is "arrived", "go out" as "doing" is "going out". A first word that is not a plain lower-case word is left.
 */
export function verbFor(place: VerbPlace, words: string): string {
  const match = /^([a-z]+)(.*)$/s.exec(words);
  if (!match || place === 'do' || !VOWEL.test(match[1]!)) return words;
  const [, base, rest] = match as unknown as [string, string, string];
  const irregular = IRREGULAR[base];
  const form =
    place === 'done' ? (irregular?.[1] ?? regularPast(base)) : place === 'did' ? (irregular?.[0] ?? regularPast(base)) : place === 'doing' ? ing(base) : third(base);
  return form + rest;
}

/** The forms of "be", and the second past of a verb that has two ("gotten"), which no rule above makes. */
const MORE_FORMS: Record<string, string> = { am: 'be', is: 'be', are: 'be', were: 'be', gotten: 'get' };

/** Each irregular past and participle with the verbs it belongs to ("lay" is a past of lie). */
const VERBS_OF_IRREGULAR = new Map<string, string[]>();
for (const [base, forms] of Object.entries(IRREGULAR)) {
  for (const form of new Set(forms)) {
    if (form !== base) VERBS_OF_IRREGULAR.set(form, [...(VERBS_OF_IRREGULAR.get(form) ?? []), base]);
  }
}

/**
 * Forms that are a noun before the second word of a verb's phrase far more often: "a warm meeting with" is not meet
 * with, "no plans on" not plan on (14 of 16 and 6 of 6 uses in UD English EWT, 25 Dec 2026).
 */
const MOSTLY_NOUNS: ReadonlySet<string> = new Set(['meeting', 'plans']);

/** What a regular ending may have replaced, longest first: "carried" is carry, "making" make, "stopped" stop. */
const REGULAR_ENDINGS: readonly (readonly [ending: RegExp, ...bases: string[]])[] = [
  [/ying$/, 'y', 'ie'],
  [/(?:ied|ies)$/, 'y', 'ie'],
  [/(?:ing|ed)$/, '', 'e'],
  [/es$/, '', 'e'],
  [/s$/, ''],
];

/**
 * The verbs `word` (lower case) may be a form of, in their dictionary form: "took" is take, "making" make, "lay" lie.
 * Only the spelling is known here, so a word that is no verb may get one too ("species": specy): the caller asks only
 * about verbs it knows.
 */
export function verbsOf(word: string): string[] {
  if (MOSTLY_NOUNS.has(word)) return [];
  const known = [...(MORE_FORMS[word] ? [MORE_FORMS[word]] : []), ...(VERBS_OF_IRREGULAR.get(word) ?? [])];
  const guessed = REGULAR_ENDINGS.flatMap(([ending, ...bases]) => {
    if (!ending.test(word)) return [];
    const stem = word.replace(ending, '');
    const undoubled = /([bcdfgklmnprstvz])\1$/.test(stem) ? [stem.slice(0, -1)] : [];
    return [...bases.map((base) => stem + base), ...undoubled];
  });
  return [...new Set([...known, ...guessed.filter((base) => VOWEL.test(base) && [regularPast(base), ing(base), third(base)].includes(word))])];
}
