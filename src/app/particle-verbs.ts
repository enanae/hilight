/**
 * Verbs whose particle stands apart from them (RC4, see text/particle-verbs.ts), learned from the dictionary one at a
 * time: when the reader opens a verb whose clause holds a particle ("fängt" in "Sie fängt morgen an"), the joined verb
 * (anfangen) is looked up once; when the dictionary has it, it is kept for the printed verb and that particle, in
 * localStorage per language, and the text is split again, so that this verb and every one printed the same way with
 * the same particle is saved under the joined verb. Its level is the joined verb's own: no level is moved.
 */
import { lookupExact } from '../dictionary/lookup';
import { readStored, writeStored } from '../storage';
import { clauseParticle, hasParticleVerbs, joinedVerbForms, particleVerbKey, setParticleVerbs } from '../text/particle-verbs';
import { normalizeWord, type Token } from '../text/tokenizer';
import type { DictionaryEntry } from '../types';
import { wordSplitting } from './state';

const STORAGE_KEY = 'hilight-particle-verbs';

type Stored = Record<string, Record<string, string>>;

function stored(): Stored {
  try {
    const value: unknown = JSON.parse(readStored(STORAGE_KEY) ?? '{}');
    return typeof value === 'object' && value !== null ? (value as Stored) : {};
  } catch {
    return {};
  }
}

/** Hand every language's joined verbs to the tokenizer. */
function useStored(all: Stored): void {
  for (const [language, verbs] of Object.entries(all)) {
    if (typeof verbs !== 'object' || verbs === null) continue;
    setParticleVerbs(language, new Map(Object.entries(verbs).filter((pair): pair is [string, string] => typeof pair[1] === 'string')));
  }
}

useStored(stored());

/** Joined verbs the dictionary has no entry for, this session, so that each is asked for once. */
const missing = new Set<string>();

/** Whether a dictionary line is about a verb (not an adverb). */
const isVerb = (partOfSpeech: string) => /^verb\b/i.test(partOfSpeech);

/** The verb's dictionary forms its entry gives: the verbs it is a form of ("fängt": fangen), and itself when it is a verb of its own. */
export function verbForms(entry: DictionaryEntry): string[] {
  const found: string[] = [];
  for (const definition of entry.definitions) {
    if (!isVerb(definition.partOfSpeech)) continue;
    const form = definition.formOf ? definition.lemma : entry.word;
    if (form && !found.includes(form)) found.push(form);
  }
  return found;
}

/**
 * Look for the joined verb of the word at `index` of `tokens` (a block of text, split), whose entry is `entry`: the
 * first joined form the dictionary has an entry for. When there is one, it is kept, the text is split again, and it is
 * returned; null when the clause has no particle for it, or the dictionary has none of the joined forms.
 */
export async function learnParticleVerb(
  language: string,
  tokens: readonly Token[],
  index: number,
  entry: DictionaryEntry,
  signal?: AbortSignal,
  background = false,
): Promise<string | null> {
  if (!hasParticleVerbs(language)) return null;
  const token = tokens[index];
  if (!token?.isWord || token.joined !== undefined || token.lemma !== undefined) return null;
  const normalize = (word: string) => normalizeWord(word, language);
  const found = clauseParticle(tokens, index, language, normalize);
  if (!found) return null;
  const asked = [...new Set(verbForms(entry).flatMap((verb) => joinedVerbForms(language, normalize(verb), found)))];
  const forms = asked.filter((form) => !missing.has(`${language}\n${form}`));
  if (forms.length === 0) return null;
  const result = await lookupExact(language, forms, signal ? { signal } : {});
  if (signal?.aborted) return null;
  if (!result.ok) {
    if (result.reason === 'not-found') for (const form of forms) missing.add(`${language}\n${form}`);
    return null;
  }
  const joined = normalize(result.entry.word);
  keep(language, particleVerbKey(normalize(token.text), found), joined, background);
  return joined;
}

/** How long verbs learned ahead of reading are gathered before the text is split again, once for all of them. */
const SPLIT_AGAIN_AFTER_MS = 1500;
let splitLater: ReturnType<typeof setTimeout> | null = null;

/** Keep a joined verb and split the text again: at once for the verb the reader opened, else once for a batch. */
function keep(language: string, key: string, joined: string, background: boolean): void {
  const all = stored();
  const verbs = { ...(all[language] ?? {}), [key]: joined };
  all[language] = verbs;
  // Not kept when storage is refused: the verb holds until the page is closed.
  writeStored(STORAGE_KEY, JSON.stringify(all));
  setParticleVerbs(language, new Map(Object.entries(verbs)));
  const splitAgain = () => {
    splitLater = null;
    wordSplitting.value = { count: wordSplitting.value.count + 1, language };
  };
  if (splitLater) clearTimeout(splitLater);
  if (background) splitLater = setTimeout(splitAgain, SPLIT_AGAIN_AFTER_MS);
  else splitAgain();
}

/** Forget the joined verbs, for tests. */
export function forgetParticleVerbs(): void {
  for (const language of Object.keys(stored())) setParticleVerbs(language, new Map());
  writeStored(STORAGE_KEY, '{}');
  missing.clear();
}
