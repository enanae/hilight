/**
 * The dictionary forms of words, as far as this device knows them, for
 * recognising a saved phrase in another inflection ("no mostraban señales"
 * after "no mostraba señales" was saved: both verbs are forms of mostrar).
 *
 * A word's saved form (its span's data-word) is already its dictionary form
 * where the language's analyser gives one (Japanese, Chinese, Korean); for the
 * other languages it is the printed word, and its dictionary form becomes
 * known only from a dictionary entry: the lemma cache that the vocabulary
 * panel fills (`lemma-cache` in hilight-vocab), and every entry this session
 * reads or looks up (lookup-events.ts). Forms learned from an inflected
 * entry are added to the lemma cache, so that they are there after a reload,
 * and so is a lookup's answer that a word is its own dictionary form.
 * A word whose form is not known stands for itself.
 *
 * A table of forms for the language (src/forms/, downloaded when a book in
 * the language opens) is one more source, read in place and never copied into
 * the lemma cache. When a word has several dictionary forms, the one it
 * follows is chosen in this order (the reader's own correction, rule (a), is
 * applied before: the corrected word is the one asked about). A word whose
 * table lists the word itself first is a dictionary form in its own right
 * (Spanish "la", "una", "casa", "como"): it is itself, and nothing below moves
 * it. For any other word:
 *  (b) the word itself, where it is a saved word and the table lists it as a
 *      dictionary form: the reader's saved words include it by that name
 *      ("мочь", saved from "могу", is not then read as a form of смочь);
 *  (c) what a lookup of this very word gave (the lemma cache, or this session's lookups);
 *  (d) the table's own first candidate (for Norwegian the Wiktionary table
 *      comes before the word bank's, see public/forms/tables.json, so the first
 *      candidate is the Wiktionary table's where it knows the word).
 * A word the table does not know is itself.
 *
 * The levels the reader has given play no part in the choice. Until 22 Dec 2026
 * a word followed the candidate with the highest level, so a level given to one
 * word changed another: "fue", marked as ser, showed ir's level once "voy" was
 * marked Known. For the same reason a lookup never moves a word away from a
 * dictionary form whose level it shows (learn).
 *
 * The answer is followed while it changes (at most a few steps).
 *
 * Word levels follow the same forms (src/vocab/level-forms.ts): a level is
 * stored on a word's dictionary form, and formsOf() names the printed forms
 * that show it.
 */
import { foregroundLookups, onRemembered } from '../dictionary/lookup-events';
import { whenReaderPauses } from '../reader-pause';
import { formsWithLevelOf, formTableSettled, onFormTable, tableAnswer, type TableAnswer } from '../forms/tables-in-use';
import { getLemmas, putLemmas } from '../vocab/db';
import { readStored, writeStored } from '../storage';
import { oneWordForm, oneWordForms, spellingKeyOf } from '../text/word-key';
import type { DictionaryEntry } from '../types';

export interface FormStore {
  /** The word's dictionary form, or the word itself when it is not known. */
  formOf(language: string, word: string): string;
  /** The words known to have this dictionary form (not the form itself), in the order they became known. */
  formsOf(language: string, form: string): string[];
  /** Store the word's known dictionary form in the lemma cache, so that it is known after a reload. */
  keep(language: string, word: string): void;
  /** The word's dictionary form from the table, the saved words and the reader's readings, leaving out what was looked up on this device. */
  formWithoutLookups(language: string, word: string): string;
  /**
   * The reader gave the word a level, and it shows that of `shown` because of a lookup, where the table alone would
   * lead to another word: kept as their reading of it (readAs). The reading goes into backups and stays when the lemma
   * cache is emptied, so the word shows its level on the reader's next phone too. A word the table does not know keeps
   * its form in the lemma cache only: in a language without a table that is most words, too many for the browser's
   * small storage.
   */
  keepReading(language: string, word: string, shown: string): void;
  /** Work the language's words out afresh: its table's answers were put in place before any was shown (registry.ts useKeptAnswers). Listeners hear nothing. */
  askAgain(language: string): void;
  /** Read the language's cached forms (once; a failed read counts as none). */
  load(language: string): Promise<void>;
  /** Record a word's dictionary form; `keep` also stores it in the lemma cache. Listeners hear of it when it is new. */
  learn(language: string, word: string, form: string, keep?: boolean): void;
  /**
   * Hear of words whose form became known or changed, per language; `all`
   * when any word's may have (a table of forms added or removed). Returns a
   * function that stops listening.
   */
  subscribe(listener: (language: string, words: string[], all?: boolean, reread?: boolean) => void): () => void;
  /** Whether the word's dictionary form is known: from a lookup, the lemma cache or the table (also when it is the word itself). */
  known(language: string, word: string): boolean;
  /** The dictionary forms the word could follow: the table's (the word itself included when the table lists it) and a lookup's answer, in that order. */
  candidates(language: string, word: string): string[];
  /** Whether the table lists the word as a dictionary form, whatever its spelling usually is ("dør", a door, mostly "dies"). */
  isDictionaryForm(language: string, word: string): boolean;
  /** Words that may show this dictionary form's level, whichever they follow now (for repainting): every word ever asked about that led to it is one. */
  relatedForms(language: string, form: string): string[];
  /** What the reader has saved, for rule (b) and learn(). */
  useSaved(saved: SavedLevels): void;
  /** Whether the answers for the language are final: its table is in use, or none will come. Before that they come from lookups alone. */
  settled(language: string): boolean;
  /**
   * The reader reads this spelling as `form`: they gave `form` a level while the word panel showed its meaning for the
   * spelling (src/app/context-word.ts). The spelling follows `form` from now on, before every rule below, a headword of
   * its own too ("aguanta", a rare noun, read as aguantar: Ane, 10 Dec, saw her mark go as the panel moved on). Kept
   * on this device. `form` may be the spelling itself: the reader reads it as its own word, not the usual word the
   * table makes it a form of ("una mata", a shrub, not a form of matar: Ane, 10 Dec).
   */
  readAs(language: string, word: string, form: string): void;
  /** The word the reader reads this spelling as (readAs), if any. */
  readingOf(language: string, word: string): string | undefined;
}

/** What the choice of a dictionary form needs to know about the saved words. */
export interface SavedLevels {
  isSaved(language: string, word: string): boolean;
  /** The other word whose level this word shows, if it shows one. */
  showsLevelOf(language: string, word: string): string | undefined;
  /** Changes whenever a word is saved or forgotten; without it, every answer is worked out afresh. */
  version?(): number;
}

/** The table answers kept per language before the memo is emptied: the words of the books read, not the table. */
const MEMO_LIMIT = 50_000;
/** How many times a dictionary form's own dictionary form is followed. */
const MAX_STEPS = 4;

export interface FormTables {
  /** The language's table's answer for a word, or null (no table, or not in it). */
  answer(language: string, word: string): TableAnswer | null;
  formsOf(language: string, lemma: string): string[];
  /** Hear when a language's table changes, or becomes settled. */
  subscribe(listener: (language: string) => void): () => void;
  /** Whether the language's table is in use or known not to come (see formTableSettled); always, when absent. */
  settled?(language: string): boolean;
}

/** The map's value for the key, made and set first when there is none. */
function made<K, V>(map: Map<K, V>, key: K, make: () => V): V {
  let value = map.get(key);
  if (value === undefined) map.set(key, (value = make()));
  return value;
}

/**
 * formOf's answers, per language, kept while the saved words they were worked out from stay the same ones: opening Vocabulary
 * asks for the form of every saved word several times over (4,000 words: a third of a second at 4x, 21 Dec 2026).
 * `version` changes whenever a word is saved or forgotten; without one, every answer is worked out afresh. The store forgets a
 * language's answers whenever anything else they depend on changes (`forget`).
 */
function formMemory(walk: (language: string, word: string) => string) {
  let version: (() => number) | undefined;
  const answered = new Map<string, { saved: number; forms: Map<string, string> }>();
  return {
    use(next: (() => number) | undefined): void {
      version = next;
      answered.clear();
    },
    forget(language: string): void {
      answered.delete(language);
    },
    formOf(language: string, word: string): string {
      if (!version) return walk(language, word);
      const saved = version();
      let kept = answered.get(language);
      if (!kept || kept.saved !== saved) answered.set(language, (kept = { saved, forms: new Map() }));
      let form = kept.forms.get(word);
      if (form === undefined) {
        if (kept.forms.size >= MEMO_LIMIT) kept.forms.clear();
        form = walk(language, word);
        kept.forms.set(word, form);
      }
      return form;
    },
  };
}

/** The table's answers for the words asked about so far, per language (null: not in the table); `joined` hears of each verb found under pronouns. */
function tableMemory(tables: FormTables | null, joined: (language: string, word: string, verb: string) => void) {
  const answered = new Map<string, Map<string, TableAnswer | null>>();
  return {
    forget(language: string): void {
      answered.delete(language);
    },
    answer(language: string, word: string): TableAnswer | null {
      if (!tables) return null;
      const answers = made(answered, language, () => new Map<string, TableAnswer | null>());
      let answer = answers.get(word);
      if (answer === undefined) {
        if (answers.size >= MEMO_LIMIT) answers.clear();
        answer = tables.answer(language, word);
        answers.set(word, answer);
        if (answer?.pronouns) for (const verb of answer.candidates) joined(language, word, verb);
      }
      return answer;
    },
  };
}

/** The tables in use (src/forms/tables-in-use.ts). */
export const registryTables: FormTables = {
  answer: tableAnswer,
  formsOf: formsWithLevelOf,
  subscribe: onFormTable,
  settled: formTableSettled,
};

/** The spellings the reader reads as another word (readAs), per language, read once from where they are kept; `each` hears of every one read. */
function keptReadings(readings: Readings, each: (language: string, word: string, form: string) => void) {
  const known = new Map<string, Map<string, string>>();
  /** Per language, readings about to be written: a mark on a whole page keeps many, written together. */
  const waiting = new Map<string, Map<string, string>>();
  const of = (language: string): Map<string, string> => {
    let map = known.get(language);
    if (!map) {
      known.set(language, (map = oneWordForms(language, readings.read(language))));
      for (const [word, form] of map) if (form !== word) each(language, word, form);
    }
    return map;
  };
  return {
    of,
    set(language: string, word: string, form: string): void {
      of(language).set(word, form);
      if (form !== word) each(language, word, form);
      const unwritten = waiting.get(language);
      if (unwritten) {
        unwritten.set(word, form);
        return;
      }
      waiting.set(language, new Map([[word, form]]));
      queueMicrotask(() => {
        const given = waiting.get(language)!;
        waiting.delete(language);
        readings.add(language, given);
      });
    },
    /** Take in the readings another tab kept since; `changed` hears of the words they are for. */
    takeIn(changed: (language: string, words: string[]) => void): void {
      for (const [language, map] of known) {
        const news = [...readings.read(language)].filter(([word, form]) => map.get(word) !== form);
        for (const [word, form] of news) {
          map.set(word, form);
          if (form !== word) each(language, word, form);
        }
        if (news.length > 0) changed(language, news.map(([word]) => word));
      }
    },
  };
}

/**
 * Whether a lookup's answer that the word is its own dictionary form gives way to the table: one that lists it as such
 * but puts another first, the word it usually is, counted in real text (usual.ts). "baja" has a noun of its own, but in
 * "una voz baja" and mostly it is bajo, "low" (Ane, 10 Dec). So does one that the table lists only as a form: Polish
 * poszła, "she went", has a page that says "get out!" first (26 Dec 2026).
 */
const isUsuallyAnother = ({ counted, candidates, self }: TableAnswer): boolean => counted === true || candidates.includes(self);

export function createFormStore({
  read = (language) => getLemmas(language),
  write = (language, lemmas) => putLemmas(language, lemmas),
  tables = null,
  readings = storedReadings,
}: {
  read?: (language: string) => Promise<Map<string, string | null>>;
  write?: (language: string, lemmas: Map<string, string | null>) => Promise<void>;
  tables?: FormTables | null;
  readings?: Readings;
} = {}): FormStore {
  const forms = new Map<string, Map<string, string>>();
  /** Per language: words a lookup said are their own dictionary form. */
  const itself = new Map<string, Set<string>>();
  let saved: SavedLevels = { isSaved: () => false, showsLevelOf: () => undefined };
  const memory = formMemory((language, word) => walk(language, word));
  const { forget } = memory;
  /** Per language: each dictionary form's words, the reverse of `forms`. */
  const reverse = new Map<string, Map<string, Set<string>>>();
  /** Per language: each dictionary form with the words asked about that led to it, whatever rule led there (a genitive, an older spelling, Arabic without hamza: spellings the table lists under no word). */
  const askedOf = new Map<string, Map<string, Set<string>>>();
  const readAsKept = keptReadings(readings, (language, word, form) => addReverse(language, word, form));
  const readAsOf = readAsKept.of;
  const addReverse = (language: string, word: string, form: string) => made(made(reverse, language, () => new Map()), form, () => new Set<string>()).add(word);
  // The table lists no verb with two pronouns joined ("devolviéndosela"): the verb's forms do not name it, so it is
  // linked here, to be painted again when the verb's level changes.
  const asked = tableMemory(tables, (language, word, verb) => addReverse(language, word, verb));
  const answerOf = asked.answer;
  /** Per language: the words whose form has been written to the lemma cache by keep() or learn(). */
  const kept = new Map<string, Set<string>>();
  const loading = new Map<string, Promise<void>>();
  const listeners = new Set<(language: string, words: string[], all: boolean, reread: boolean) => void>();

  const of = (language: string) => made(forms, language, () => new Map());
  const reverseOf = (language: string) => made(reverse, language, () => new Map());
  const keptOf = (language: string) => made(kept, language, () => new Set());
  /** Record word -> form (the word itself: no form) in both directions. */
  const link = (language: string, word: string, form: string) => {
    forget(language);
    const map = of(language);
    const back = reverseOf(language);
    const old = map.get(word);
    if (old !== undefined) back.get(old)?.delete(word);
    if (form === word) map.delete(word);
    else {
      map.set(word, form);
      made(back, form, () => new Set()).add(word);
    }
  };
  const notify = (language: string, words: string[], all = false, reread = false) => {
    if (words.length > 0 || all) for (const listener of [...listeners]) listener(language, words, all, reread);
  };
  const itselfOf = (language: string) => made(itself, language, () => new Set());

  /** One step of the order (b) to (d); without a table, the lookup's answer or the word. */
  function choose(language: string, word: string, lookups = true): string {
    // How the reader reads this spelling comes first (readAs).
    const read = readAsOf(language).get(word);
    if (read !== undefined) return read;
    const looked = lookups ? forms.get(language)?.get(word) : undefined;
    const answer = answerOf(language, word);
    if (!answer) return looked ?? word;
    // A headword of its own ("la", "una", "casa": the table lists the word's own entry first) is itself: no level
    // given to another candidate ("ella", "uno") and no lookup moves it. "Status follows" still offers the others.
    const first = answer.candidates[0];
    if (first !== undefined && first === answer.self) return answer.genitive ? answer.self : word;
    // (b) a saved word that the table lists as a dictionary form is that word.
    const own = saved.isSaved(language, word) ? answer.candidates.find((c) => c === word || spellingKeyOf(c, language) === word) : undefined;
    if (own !== undefined) return own;
    const isItself = lookups && itself.get(language)?.has(word) === true;
    // Words that share a level by the list (word-pairs.ts) share it whatever a lookup says: "mich", looked up, has the
    // level of ich. Only one that was given a level of its own after a lookup, before 29 Dec 2026, keeps it.
    if (first !== undefined && answer.paired && !(isItself && saved.isSaved(language, word))) return first;
    // (c) what a lookup of this word gave.
    if (looked !== undefined) return looked;
    // (d) the table's first candidate.
    return isItself && !isUsuallyAnother(answer) ? word : (first ?? word);
  }

  /**
   * Words that may show this dictionary form's level: its forms in the table and from lookups, and the forms lookups
   * gave of those, up to MAX_STEPS away (rió, an older spelling, is looked up as rio, which the table makes a form of
   * reír: rió shows reír's level, so it is repainted when reír's changes).
   */
  function relatedForms(language: string, form: string): string[] {
    const learned = (word: string) => reverse.get(language)?.get(word) ?? [];
    const found = new Set<string>([...learned(form), ...(askedOf.get(language)?.get(form) ?? []), ...(tables ? tables.formsOf(language, form) : [])]);
    found.delete(form);
    let step = [...found];
    for (let depth = 1; depth < MAX_STEPS && step.length > 0; depth++) {
      const next: string[] = [];
      for (const word of step) for (const further of learned(word)) if (further !== form && !found.has(further)) next.push(further);
      for (const word of next) found.add(word);
      step = next;
    }
    return [...found];
  }

  /** Whether the table lists the word as a dictionary form of its own (whatever it puts first). */
  function isHeadword(language: string, word: string): boolean {
    const answer = answerOf(language, word);
    return answer !== null && !answer.genitive && answer.candidates.includes(word);
  }

  const formOf = memory.formOf;

  /** The dictionary form the word's level follows, step by step through choose (formOf without its memory); without `lookups`, what the table and the saved words alone give. */
  function walk(language: string, word: string, lookups = true): string {
    let current = word;
    const seen = [word];
    for (let step = 0; step < MAX_STEPS; step++) {
      // A dictionary form reached from another spelling is that word: which word its own spelling usually is
      // (usual.ts) says nothing about the form that led to it. "døra", the door, is a form of dør; "dør" printed
      // alone is mostly "dies" (dø), but døra is not; nor is "spilleren" (the player) a form of spille (to play).
      // Nor does how the reader reads that spelling alone: "lew" read as lwica, the lioness, left lwa a form of lew, the lion.
      if (step > 0 && isHeadword(language, current)) break;
      // A spelling the reader reads as a dictionary form is read as that word itself, not walked on to the word that
      // form usually is: "los pedidos" marked as the noun pedido, "order", keeps its level on pedido, though the
      // spelling pedido alone is usually the verb pedir's participle (Ane, 10 Dec 2026).
      const read = readAsOf(language).get(current);
      if (read !== undefined) {
        if (read !== word) made(made(askedOf, language, () => new Map()), read, () => new Set()).add(word);
        return read;
      }
      const next = choose(language, current, lookups);
      if (next === current || seen.includes(next)) break;
      seen.push(next);
      current = next;
      made(made(askedOf, language, () => new Map()), current, () => new Set()).add(word);
    }
    return current;
  }

  /** The words whose dictionary form may change with this word's: itself, and those that lead through it (rió through rio). */
  const withDependents = (language: string, word: string): string[] => [word, ...relatedForms(language, word)];

  readings.subscribe?.(() =>
    readAsKept.takeIn((language, words) => {
      forget(language);
      notify(language, words.flatMap((word) => withDependents(language, word)), false, true);
    }),
  );

  const askAgain = (language: string) => {
    asked.forget(language);
    forget(language);
  };

  tables?.subscribe((language) => {
    askAgain(language);
    notify(language, [], true);
  });

  return {
    formOf,

    askAgain,

    formsOf(language, form) {
      return relatedForms(language, form).filter((word) => formOf(language, word) === form);
    },

    relatedForms,

    known(language, word) {
      return forms.get(language)?.has(word) === true || itself.get(language)?.has(word) === true || answerOf(language, word) !== null;
    },

    candidates(language, word) {
      const answer = answerOf(language, word);
      const result = answer ? [...answer.candidates] : [];
      if (answer?.genitive && !result.includes(answer.self)) result.unshift(answer.self);
      const looked = forms.get(language)?.get(word);
      if (looked !== undefined && !result.includes(looked)) result.push(looked);
      return result;
    },

    useSaved(levels) {
      saved = levels;
      memory.use(levels.version);
    },

    settled: (language) => tables?.settled?.(language) ?? true,

    keep(language, word) {
      const form = forms.get(language)?.get(word);
      const done = keptOf(language);
      if (form === undefined || done.has(word)) return;
      done.add(word);
      Promise.resolve()
        .then(() => write(language, new Map([[word, form]])))
        .catch(() => done.delete(word));
    },

    keepReading(language, word, shown) {
      if (answerOf(language, word) === null || readAsOf(language).has(word)) return;
      // The word shows the same as before: nobody needs to hear of it.
      readAsKept.set(language, word, shown);
    },

    formWithoutLookups: (language, word) => walk(language, word, false),

    isDictionaryForm: isHeadword,

    load(language) {
      let pending = loading.get(language);
      if (!pending) {
        pending = Promise.resolve(language).then(read).then(
          (lemmas) => {
            forget(language);
            const map = of(language);
            const changed: string[] = [];
            for (const [word, lemma] of lemmas) {
              if (lemma === word && !map.has(word)) {
                itselfOf(language).add(word);
                keptOf(language).add(word);
              }
              // A form learned this session meanwhile is newer than the cache's.
              if (lemma && lemma !== word && !map.has(word)) {
                link(language, word, lemma);
                keptOf(language).add(word);
                changed.push(word);
              }
            }
            notify(language, changed);
          },
          () => {},
        );
        loading.set(language, pending);
      }
      return pending;
    },

    learn(language, word, answer, keep = false) {
      // A word that shows another word's level stays with that word: looking it up never takes away the level it shows.
      const form = oneWordForm(language, word, saved.showsLevelOf(language, word) ?? answer);
      forget(language);
      const map = of(language);
      if (form === word) {
        const own = itselfOf(language);
        const before = formOf(language, word);
        own.add(word);
        forget(language);
        // An earlier answer in the cache is replaced: left there, it came back at the next start ("всём", found as всё, then as itself).
        const replaces = map.has(word);
        if (replaces) link(language, word, word);
        // Kept like an inflected form's answer: otherwise the table's choice would come back after a reload, and the
        // word's level would move to another word on its own (R21 kasia-3, "brenner" looked up as itself).
        if (replaces || !keptOf(language).has(word)) {
          keptOf(language).add(word);
          Promise.resolve()
            .then(() => write(language, new Map([[word, word]])))
            .catch(() => keptOf(language).delete(word));
        }
        // A table's choice for the word gives way to the lookup's answer that it is its own dictionary form.
        if (before !== word) notify(language, withDependents(language, word));
        return;
      }
      if (map.get(word) === form) return;
      // A cached answer that the word is its own dictionary form is replaced, so that a reload gives this one.
      const wasItself = itself.get(language)?.delete(word) === true && keptOf(language).has(word);
      link(language, word, form);
      keptOf(language).delete(word);
      if (keep || wasItself) {
        keptOf(language).add(word);
        Promise.resolve()
          .then(() => write(language, new Map([[word, form]])))
          .catch(() => keptOf(language).delete(word));
      }
      notify(language, withDependents(language, word));
    },

    readingOf: (language, word) => readAsOf(language).get(word),

    readAs(language, word, answer) {
      const form = oneWordForm(language, word, answer);
      const earlier = readAsOf(language).get(word);
      if (earlier === form) return;
      forget(language);
      if (earlier !== undefined) reverse.get(language)?.get(earlier)?.delete(word);
      readAsKept.set(language, word, form);
      notify(language, withDependents(language, word), false, true);
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The dictionary form an entry gives for the word it was asked for: its lemma for an inflected form, else the form it was found under. */
export function entryForm(language: string, word: string, entry: DictionaryEntry): string {
  return oneWordForm(language, word, entry.lemma ?? entry.word ?? word);
}

/**
 * The dictionary forms an entry offers for the word, first the one its level
 * follows (entryForm), then those of its other form-of lines ("dragen": the
 * noun drage, then the verb dra). A sense the word has as itself is offered
 * only when it comes first.
 */
export function entryForms(language: string, word: string, entry: DictionaryEntry): string[] {
  const named = entry.definitions.flatMap(({ formOf, lemma }) => (formOf && lemma ? [oneWordForm(language, word, lemma)] : []));
  return [...new Set([entryForm(language, word, entry), ...named])];
}

/** Where the spellings the reader reads as another word are kept. */
export interface Readings {
  read(language: string): Map<string, string>;
  /** Keep these beside the ones kept already: another tab may have added its own since they were read. */
  add(language: string, readings: ReadonlyMap<string, string>): void;
  /** Hear when another tab has kept more. */
  subscribe?(listener: () => void): void;
}

/** Where the readings of every language are kept, as { language: { spelling: word } } (the spelling itself: its own word); backed up as `readAs` (backup.ts). */
export const READ_AS_KEY = 'hilight-read-as';

/** A stored map of readings, cleaned of anything else; undefined when nothing is left. */
export function cleanReadings(value: unknown): Record<string, Record<string, string>> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const result: Record<string, Record<string, string>> = {};
  for (const [language, words] of Object.entries(value as Record<string, unknown>)) {
    if (typeof words !== 'object' || words === null || Array.isArray(words)) continue;
    const kept = Object.entries(words as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '');
    if (kept.length > 0) result[language] = Object.fromEntries(kept);
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function readAllReadings(): Record<string, Record<string, string>> {
  try {
    return (typeof window === 'undefined' ? undefined : cleanReadings(JSON.parse(readStored(READ_AS_KEY) ?? 'null'))) ?? {};
  } catch {
    return {};
  }
}

/** Kept in the browser's storage under one key, for every language. */
export const storedReadings: Readings = {
  read(language) {
    const kept = readAllReadings()[language];
    if (kept) return new Map(Object.entries(kept));
    // Kept under a key per language for a few hours on 10 Dec (PR 741): read once from there.
    try {
      const old = typeof window === 'undefined' ? null : cleanReadings({ [language]: JSON.parse(readStored(`${READ_AS_KEY}-${language}`) ?? 'null') });
      return new Map(Object.entries(old?.[language] ?? {}));
    } catch {
      return new Map();
    }
  },
  add(language, readings) {
    if (typeof window === 'undefined') return;
    const all = readAllReadings();
    // read(): the ones kept under a key per language too.
    all[language] = { ...Object.fromEntries(this.read(language)), ...Object.fromEntries(readings) };
    writeStored(READ_AS_KEY, JSON.stringify(all));
  },
  subscribe(listener) {
    if (typeof window !== 'undefined') window.addEventListener('storage', (event) => event.key === READ_AS_KEY && listener());
  },
};

export const forms: FormStore = createFormStore({ tables: registryTables });

/** Readings from a backup: a spelling read here already keeps its reading on this device. */
export function mergeReadings(restored: Record<string, Record<string, string>>): void {
  for (const [language, words] of Object.entries(restored)) {
    for (const [word, form] of Object.entries(words)) if (forms.readingOf(language, word) === undefined) forms.readAs(language, word, form);
  }
}

onRemembered((language, word, entry) => {
  // An inflected form's lemma is kept (the lemma cache holds the same answer, see lemmaOf in wiktionary.ts).
  const learn = () => forms.learn(language, word, entryForm(language, word, entry), entry.lemma !== undefined && entry.word === word);
  // An answer nobody is waiting for (a word looked up ahead) is learnt in a pause between the reader's presses: it
  // may show many words of the page at a new level, and a press then would wait for it (see reader-pause.ts).
  if (foregroundLookups() > 0) learn();
  else whenReaderPauses(learn);
});
