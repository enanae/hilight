/**
 * The base form of an English word, as near as its spelling shows: what the sentence translation and a definition are
 * compared by (sense-fit.ts). The translation into English says "spent" or "wore", a definition "to spend (time)" or
 * "to wear": without the irregular forms, the sense that fits is not found ("Il passa trois jours" was read as "to
 * pass", not "to spend (time)", check of 10 Dec 2026).
 */

/** English irregular verbs: base form, past tense, past participle (several spellings joined by /). */
const IRREGULAR_VERBS = `
arise arose arisen|awake awoke awoken|be was/were been|bear bore borne/born|beat beat beaten|become became become
begin began begun|bend bent bent|bet bet bet|bid bid bid|bind bound bound|bite bit bitten|bleed bled bled|blow blew blown
break broke broken|breed bred bred|bring brought brought|build built built|burn burnt burnt|burst burst burst
buy bought bought|cast cast cast|catch caught caught|choose chose chosen|cling clung clung|come came come|cost cost cost
creep crept crept|cut cut cut|deal dealt dealt|dig dug dug|do did done|draw drew drawn|dream dreamt dreamt
drink drank drunk|drive drove driven|dwell dwelt dwelt|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt
fight fought fought|find found found|flee fled fled|fling flung flung|fly flew flown|forbid forbade forbidden
forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got got/gotten|give gave given|go went gone
grind ground ground|grow grew grown|hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit
hold held held|hurt hurt hurt|keep kept kept|kneel knelt knelt|know knew known|lay laid laid|lead led led
lean leant leant|leap leapt leapt|learn learnt learnt|leave left left|lend lent lent|let let let|lie lay lain
light lit lit|lose lost lost|make made made|mean meant meant|meet met met|pay paid paid|put put put|quit quit quit
read read read|rid rid rid|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen
seek sought sought|sell sold sold|send sent sent|set set set|sew sewed sewn|shake shook shaken|shed shed shed
shine shone shone|shoot shot shot|show showed shown|shrink shrank shrunk|shut shut shut|sing sang sung|sink sank sunk
sit sat sat|slay slew slain|sleep slept slept|slide slid slid|sling slung slung|slit slit slit|smell smelt smelt
speak spoke spoken|speed sped sped|spell spelt spelt|spend spent spent|spill spilt spilt|spin spun spun|spit spat spat
split split split|spoil spoilt spoilt|spread spread spread|spring sprang sprung|stand stood stood|steal stole stolen
stick stuck stuck|sting stung stung|stink stank stunk|stride strode stridden|strike struck struck|string strung strung
strive strove striven|swear swore sworn|sweep swept swept|swell swelled swollen|swim swam swum|swing swung swung
take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|throw threw thrown
thrust thrust thrust|tread trod trodden|understand understood understood|wake woke woken|wear wore worn
weave wove woven|weep wept wept|win won won|wind wound wound|withdraw withdrew withdrawn|wring wrung wrung
write wrote written`;

/** Other English words whose base form their spelling does not show. */
const OTHER_FORMS: Record<string, string> = {
  is: 'be', are: 'be', am: 'be', being: 'be', "'s": 'be', "'re": 'be', "'m": 'be',
  has: 'have', having: 'have', does: 'do', goes: 'go',
  // -ing forms too short for the rule below: "What are you doing?" must match "to do" (first-page check of 14 Dec).
  doing: 'do', going: 'go', dying: 'die', lying: 'lie', tying: 'tie', eying: 'eye',
  // Nor -ed ones: Portuguese usavam, "used the money", was "to be used to", not "to use" (starter book, 28 Dec 2026).
  used: 'use', died: 'die', lied: 'lie', tied: 'tie', owed: 'owe', aged: 'age',
  could: 'can', would: 'will', should: 'shall', might: 'may',
  // Not forms of "cloth", nor of "to clothe".
  clothes: 'clothes', clothing: 'clothes',
  men: 'man', women: 'woman', children: 'child', feet: 'foot', teeth: 'tooth', mice: 'mouse', geese: 'goose', people: 'person',
};

/** Forms read as words of their own: in a translation "ground" is far more often the noun than the past of "grind". */
const NOT_FORMS = new Set(['ground', 'wound', 'bound']);

const IRREGULAR: Record<string, string> = (() => {
  const table: Record<string, string> = { ...OTHER_FORMS };
  for (const entry of IRREGULAR_VERBS.trim().split(/[|\n]/)) {
    const [base, ...forms] = entry.trim().split(' ');
    for (const form of forms.flatMap((f) => f.split('/'))) {
      if (form !== base && !NOT_FORMS.has(form) && !(form in table)) table[form] = base!;
    }
  }
  return table;
})();

/** The irregular forms that are a verb's own: "went", "going"; not "men" or "could". */
const VERB_FORMS: Record<string, string> = Object.fromEntries(Object.entries(IRREGULAR).filter(([form]) => !(form in OTHER_FORMS) || form.endsWith('ing')));

/** "stopp" → "stop"; "liv" stays (the -e taken off with -ed is matched by `sameBase`). */
const undouble = (stem: string) => (/([b-df-hj-np-tv-z])\1$/.test(stem) && !/(?:ll|ss|ff|zz)$/.test(stem) ? stem.slice(0, -1) : stem);

/** The base form of an English word, as near as its spelling shows. */
export function englishBase(word: string): string {
  const w = word.toLowerCase();
  if (IRREGULAR[w]) return IRREGULAR[w];
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('ied')) return `${w.slice(0, -3)}y`;
  if (w.length > 5 && w.endsWith('ing')) return undouble(w.slice(0, -3));
  if (w.length > 4 && w.endsWith('ed')) return undouble(w.slice(0, -2));
  if (w.length > 4 && /(?:ch|sh|ss|x|z)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** Plurals in -ves, which are spelled like a verb's form ("she leaves") or like none: the noun they may be. */
const NOUNS_IN_F: Record<string, string> = {
  leaves: 'leaf', lives: 'life', knives: 'knife', wives: 'wife', wolves: 'wolf', loaves: 'loaf', halves: 'half', shelves: 'shelf', calves: 'calf', thieves: 'thief', scarves: 'scarf',
};

/** Every base form an English word may have, the one its spelling shows first: "leaves" is "leave" or "leaf". */
export function englishBases(word: string): string[] {
  const noun = NOUNS_IN_F[word.toLowerCase()];
  return noun ? [englishBase(word), noun] : [englishBase(word)];
}

/** Two base forms that are the same word: "liv" (from "lived") and "live". */
export const sameBase = (a: string, b: string) => a === b || `${a}e` === b || `${b}e` === a;

/** A stem that is a whole verb once its ending is off: "walk", "fill", "look", "open"; not "liv" or "decid", which lack an -e. */
const WHOLE_STEM = /(?<!cr)(?!ui)[aeiou][aeiou][dfklmnprt]$|(?:[aeo]w|[aeo]y|[^aeiou]y)$|[aeiou].*[^aeiou](?:en|er)$|[aeiou].*(?:ll|ss|ff|zz|ck|sh|ch|lk|nk|rk|sk|ld|nd|rd|lt|nt|rt|st|ct|pt|lp|mp|rm|rn|wn|xt)$/;

/** A stem that lacks its -e: "liv", "forc", "creat", "decid", "requir", "rais", "chang", "handl", "hop". */
const LACKS_E = /(?:[vcuz]|[^aeio]at|[iu]at|creat|[^ao]id|[^a]ir|[^o]ur|[iou]s|[ae]ng|[dr]g|[bdgkpt]l|[lnr]s)$|^[^aeiou]*[aeiou][bdkmnprt]$/;

/**
 * The verb the words start with in its dictionary form, where its spelling shows it: "planned the trip" is "plan the
 * trip", "went" is "go". The words themselves where it does not ("visited": visit, but "invited": invite) or where the
 * first word is no such form.
 */
export function startingInBaseForm(words: string): string {
  const [, first = '', rest = ''] = /^([a-z]+)(.*)$/su.exec(words) ?? [];
  const base = VERB_FORMS[first] ?? regularBase(first);
  return base ? base + rest : words;
}

/** Nouns and pronouns in -ing or -ed that are no verb's form. */
const NO_VERB = new Set(['morning', 'evening', 'nothing', 'something', 'anything', 'everything', 'during', 'ceiling', 'wedding', 'hundred', 'sacred', 'naked', 'wicked', 'indeed', 'according']);

function regularBase(word: string): string | null {
  if (NO_VERB.has(word)) return null;
  if (/[^aeiou]ied$/.test(word) && word.length > 4) return `${word.slice(0, -3)}y`;
  const stem = /^(.{2,})(?:ed|ing)$/.exec(word)?.[1];
  if (!stem) return null;
  if (WHOLE_STEM.test(stem)) return stem;
  if (undouble(stem) !== stem) return undouble(stem);
  return LACKS_E.test(stem) ? `${stem}e` : null;
}
