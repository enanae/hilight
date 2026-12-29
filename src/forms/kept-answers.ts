/**
 * What a language's table of forms said about the words of the chapters read last, kept on the device, so that a book
 * opened again shows its words' levels at once. The table itself is unpacked and indexed at every start, after the page
 * is drawn: until 24 Dec 2026 "estaba" stood underlined as Unknown for 3.5 s on a phone, for a reader who knew estar.
 *
 * Kept as text beside the tables (FORMS_CACHE), one word a line: the word, how it was found, the word the answer is
 * about, and its dictionary forms, with tabs between them.
 */
import { spellingKeyOf } from '../text/word-key';
import type { FormsStorage } from './download';
import type { TableAnswer } from './registry';

export type KeptAnswers = Map<string, TableAnswer>;

/** The most words kept for a language, those of the chapters read last: about 250 KB, read in a few milliseconds. */
export const MOST_KEPT_ANSWERS = 8000;
/** How far a word's dictionary forms are followed: a level is looked for on the dictionary form, and on that form's own (level-forms.ts). */
const FOLLOWED = 2;

const HOW_FOUND = { plain: '', genitive: 'g', pronouns: 'p', paired: 's' } as const;

const urlOf = (storage: FormsStorage, language: string): string => `${storage.base}answers.${language}.txt`;

/** The table's answers for these words, and for the dictionary forms they lead to. */
export function answersFor(language: string, words: Iterable<string>, ask: (word: string) => TableAnswer | null): KeptAnswers {
  const answers: KeptAnswers = new Map();
  const seen = new Set<string>();
  let step = [...words];
  for (let depth = 0; depth <= FOLLOWED && step.length > 0; depth++) {
    const next: string[] = [];
    for (const word of step) {
      if (seen.has(word)) continue;
      seen.add(word);
      const answer = ask(word);
      if (!answer) continue;
      answers.set(word, answer);
      // A level is saved under the form as word keys spell it: a German noun's in lower case.
      for (const form of [answer.self, ...answer.candidates]) next.push(form, spellingKeyOf(form, language));
    }
    step = next;
  }
  return answers;
}

const lineOf = (word: string, { self, candidates, genitive, pronouns, paired }: TableAnswer): string =>
  [word, genitive ? HOW_FOUND.genitive : pronouns ? HOW_FOUND.pronouns : paired ? HOW_FOUND.paired : HOW_FOUND.plain, self, ...candidates].join('\t');

function readLine(line: string): [string, TableAnswer] | null {
  const [word, found, self, ...candidates] = line.split('\t');
  if (!word || !self) return null;
  return [word, { self, candidates, ...(found === HOW_FOUND.genitive && { genitive: true }), ...(found === HOW_FOUND.pronouns && { pronouns: true }), ...(found === HOW_FOUND.paired && { paired: true }) }];
}

/** The answers kept for a language, oldest first; empty when there are none or they cannot be read. */
export async function readKeptAnswers(storage: FormsStorage, language: string): Promise<KeptAnswers> {
  try {
    const kept = await (await storage.open())?.match(urlOf(storage, language));
    if (!kept) return new Map();
    return new Map((await kept.text()).split('\n').flatMap((line) => [readLine(line)].filter((read) => read !== null)));
  } catch {
    return new Map();
  }
}

/** Keep these answers too, as the newest, in place of the oldest where there are too many. Nothing is written when all are kept already. */
export async function keepAnswers(storage: FormsStorage, language: string, answers: KeptAnswers): Promise<void> {
  const kept = await readKeptAnswers(storage, language);
  const isKept = ([word, answer]: [string, TableAnswer]) => {
    const before = kept.get(word);
    return before !== undefined && lineOf(word, before) === lineOf(word, answer);
  };
  if ([...answers].every(isKept)) return;
  for (const [word, answer] of answers) {
    kept.delete(word);
    kept.set(word, answer);
  }
  const lines = [...kept].slice(-MOST_KEPT_ANSWERS).map(([word, answer]) => lineOf(word, answer));
  try {
    await (await storage.open())?.put(urlOf(storage, language), new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
  } catch {
    // No room: the page waits for the table, as at a first visit.
  }
}

/** Forget the answers kept for a language, with its table. */
export async function removeKeptAnswers(storage: FormsStorage, language: string): Promise<void> {
  try {
    await (await storage.open())?.delete(urlOf(storage, language));
  } catch {
    // Nothing kept that could be removed.
  }
}
