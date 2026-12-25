/**
 * English verb forms for a pattern's filled-in definition (pattern-filling.ts): a gap filled with a word's dictionary
 * definition ("arrive") takes the form its place asks for, so that "have just (done)" reads "have just arrived", not
 * "have just arrive" (word panel round follow-up, 17 Dec 2026). The common irregular verbs are listed; the rest follow
 * the spelling rules.
 */

/** base: [past, past participle] for the irregular verbs a short definition is likely to start with. */
const IRREGULAR: Record<string, readonly [string, string]> = {
  be: ['was', 'been'], become: ['became', 'become'], begin: ['began', 'begun'], bend: ['bent', 'bent'], bite: ['bit', 'bitten'],
  bleed: ['bled', 'bled'], blow: ['blew', 'blown'], break: ['broke', 'broken'], bring: ['brought', 'brought'], build: ['built', 'built'],
  burn: ['burnt', 'burnt'], buy: ['bought', 'bought'], catch: ['caught', 'caught'], choose: ['chose', 'chosen'], come: ['came', 'come'],
  cost: ['cost', 'cost'], cut: ['cut', 'cut'], deal: ['dealt', 'dealt'], dig: ['dug', 'dug'], do: ['did', 'done'], draw: ['drew', 'drawn'],
  dream: ['dreamt', 'dreamt'], drink: ['drank', 'drunk'], drive: ['drove', 'driven'], eat: ['ate', 'eaten'], fall: ['fell', 'fallen'],
  feed: ['fed', 'fed'], feel: ['felt', 'felt'], fight: ['fought', 'fought'], find: ['found', 'found'], fly: ['flew', 'flown'],
  forget: ['forgot', 'forgotten'], forgive: ['forgave', 'forgiven'], freeze: ['froze', 'frozen'], get: ['got', 'got'], give: ['gave', 'given'],
  go: ['went', 'gone'], grow: ['grew', 'grown'], hang: ['hung', 'hung'], have: ['had', 'had'], hear: ['heard', 'heard'], hide: ['hid', 'hidden'],
  hit: ['hit', 'hit'], hold: ['held', 'held'], hurt: ['hurt', 'hurt'], keep: ['kept', 'kept'], know: ['knew', 'known'], lay: ['laid', 'laid'],
  lead: ['led', 'led'], leave: ['left', 'left'], lend: ['lent', 'lent'], let: ['let', 'let'], lie: ['lay', 'lain'], light: ['lit', 'lit'],
  lose: ['lost', 'lost'], make: ['made', 'made'], mean: ['meant', 'meant'], meet: ['met', 'met'], pay: ['paid', 'paid'], put: ['put', 'put'],
  quit: ['quit', 'quit'], read: ['read', 'read'], ride: ['rode', 'ridden'], ring: ['rang', 'rung'], rise: ['rose', 'risen'], run: ['ran', 'run'],
  say: ['said', 'said'], see: ['saw', 'seen'], seek: ['sought', 'sought'], sell: ['sold', 'sold'], send: ['sent', 'sent'], set: ['set', 'set'],
  shake: ['shook', 'shaken'], shine: ['shone', 'shone'], shoot: ['shot', 'shot'], show: ['showed', 'shown'], shut: ['shut', 'shut'],
  sing: ['sang', 'sung'], sink: ['sank', 'sunk'], sit: ['sat', 'sat'], sleep: ['slept', 'slept'], slide: ['slid', 'slid'], speak: ['spoke', 'spoken'],
  spend: ['spent', 'spent'], spin: ['spun', 'spun'], spread: ['spread', 'spread'], stand: ['stood', 'stood'], steal: ['stole', 'stolen'],
  stick: ['stuck', 'stuck'], strike: ['struck', 'struck'], swim: ['swam', 'swum'], swing: ['swung', 'swung'], take: ['took', 'taken'],
  teach: ['taught', 'taught'], tear: ['tore', 'torn'], tell: ['told', 'told'], think: ['thought', 'thought'], throw: ['threw', 'thrown'],
  understand: ['understood', 'understood'], wake: ['woke', 'woken'], wear: ['wore', 'worn'], win: ['won', 'won'], write: ['wrote', 'written'],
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
