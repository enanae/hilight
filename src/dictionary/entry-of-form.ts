/**
 * The whole entry of one form of a word, with its dictionary form's definitions: kept from before, else looked up and
 * kept. For what is looked up exactly as given: a phrase (lookupExact) and the parts of a compound (compound-parts.ts).
 */
import type { DictionaryEntry } from '../types';
import { putDefinition } from '../vocab/db';
import { cachedEntry } from './definition-memory';
import type { Limit } from '../limiter';
import { current } from './kept-definitions';
import { lacksLemmaDefinitions, addLemmaDefinitions } from './lemma-definitions';
import { formLookup } from './form-lookup';

export interface Lookup {
  language: string;
  template: string | null;
  source: string;
  limit: Limit;
  fresh: boolean;
}

/** One form's entry, as lookupWord finds it but without fallbacks: from the cache, else looked up, with its lemma's definitions, and cached. Null when not found, undefined when the request failed or was cancelled. */
export async function entryOf(form: string, lookup: Lookup, signal: AbortSignal): Promise<DictionaryEntry | null | undefined> {
  const { language, template, source, limit } = lookup;
  const hit = lookup.fresh ? null : current(await cachedEntry(language, form, source));
  if (hit && !lacksLemmaDefinitions(hit)) return hit;
  const result = await formLookup(language, form, template, limit)(signal);
  if (!result.ok) return result.reason === 'not-found' ? null : (hit ?? undefined);
  const missed = await addLemmaDefinitions(language, result.entry, limit, signal);
  if (signal.aborted) return undefined;
  if (!missed) putDefinition(language, form, source, result.entry).catch(() => {});
  return result.entry;
}
