/**
 * What the app's requests are answered with while two versions are compared. Nothing is sent to the network, so that
 * both versions get the same answers:
 *  - the app's own files (word forms, the downloaded dictionaries) come from public/;
 *  - Wiktionary's answers come from the recorded ones (tools/first-page-check/recorded/, compare-lookups/recorded/);
 *  - a word nothing was recorded for gets the definitions of the downloaded dictionary, written as Wiktionary's
 *    definition service writes them, so that nearly every word has an answer in every language;
 *  - a dictionary the reader set up gives the same definitions, in a common dictionary format;
 *  - any other page is not found, and any other search finds nothing.
 */
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parsePart, partFor, sectionsFromLines, type DictionaryIndex } from '../../src/dictionary/offline-dictionary';
import { WIKTIONARY_LANGUAGE_NAMES } from '../../src/dictionary/wiktionary';

/** How Wiktionary behaves: it answers, it cannot be reached, or it is too busy for one request in four. */
export type Connection = 'online' | 'offline' | 'busy';

type RecordedAnswer = [status: number, body: string];

const DEFINITIONS = 'https://en.wiktionary.org/api/rest_v1/page/definition/';
/** The address of the dictionary a reader set up instead of Wiktionary, for this comparison. */
export const OWN_DICTIONARY = 'https://dictionary.example/';
const BUSY_ONE_IN = 4;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const notFound = () => json({ title: 'Not found' }, 404);

export function readRecorded(paths: readonly string[]): Map<string, RecordedAnswer> {
  const files = paths.filter((path) => existsSync(path));
  return new Map(files.flatMap((path) => Object.entries(JSON.parse(gunzipSync(readFileSync(path)).toString('utf8')) as Record<string, RecordedAnswer>)));
}

/** The downloaded dictionary of a language, read from public/. */
class DownloadedDictionary {
  private readonly folder: string;
  private readonly index: DictionaryIndex;
  private readonly parts = new Map<string, Map<string, string[]>>();

  constructor(private readonly language: string) {
    this.folder = `public/dictionaries/${language}`;
    this.index = JSON.parse(readFileSync(`${this.folder}/index.json`, 'utf8')) as DictionaryIndex;
  }

  linesOf(word: string): string[] {
    const part = partFor(this.index, word);
    if (!part) return [];
    let words = this.parts.get(part.file);
    if (!words) {
      words = parsePart(gunzipSync(readFileSync(`${this.folder}/${part.file}`)).toString('utf8'));
      this.parts.set(part.file, words);
    }
    return words.get(word) ?? [];
  }

  /** The word's definitions as a list of meanings, or "not found". */
  plainAnswer(word: string): Response {
    const meanings = this.linesOf(word).map((line) => {
      const [, partOfSpeech, ...definitions] = line.split('\t');
      return { partOfSpeech, definitions: definitions.map((definition) => ({ definition })) };
    });
    return meanings.length > 0 ? json([{ word, meanings }]) : notFound();
  }

  /** The word's definitions as Wiktionary's definition service answers them, or "not found". */
  answer(word: string): Response {
    const name = WIKTIONARY_LANGUAGE_NAMES[this.language] ?? '';
    const sections = sectionsFromLines(this.linesOf(word), name, this.language, this.index.format);
    if (sections.length === 0) return notFound();
    return json({
      [this.language]: sections.map(({ partOfSpeech, definitions }) => ({ partOfSpeech, language: name, definitions: definitions.map((definition) => ({ definition })) })),
    });
  }
}

/** The same requests are refused in every run: chosen by their address, not by chance. */
function isRefusedWhenBusy(url: string): boolean {
  let sum = 0;
  for (const char of url) sum = (sum * 31 + char.codePointAt(0)!) >>> 0;
  return sum % BUSY_ONE_IN === 0;
}

/** How Wiktionary's page service answers for a page it does not have, and for a search with no results. */
function pageNotFound(asked: URLSearchParams): Response {
  const list = asked.get('list');
  return json(list ? { batchcomplete: '', query: { [list]: [] } } : { error: { code: 'missingtitle', info: "The page you specified doesn't exist." } });
}

function ownFile(path: string): Response {
  const file = `public${decodeURIComponent(path)}`;
  return existsSync(file) ? new Response(readFileSync(file) as BodyInit) : notFound();
}

export class Answers {
  connection: Connection = 'online';
  /** Every request to a dictionary since `takeRequests` was last called, in order. */
  private requests: string[] = [];
  private onRequest: (() => void) | null = null;
  private readonly downloaded: DownloadedDictionary;

  constructor(
    language: string,
    private readonly recorded: ReadonlyMap<string, RecordedAnswer>,
  ) {
    this.downloaded = new DownloadedDictionary(language);
  }

  takeRequests(): string[] {
    const taken = this.requests;
    this.requests = [];
    return taken;
  }

  /** Calls `listener` at every request to a dictionary, until it is given null. */
  listen(listener: (() => void) | null): void {
    this.onRequest = listener;
  }

  /** Stands in for the browser's `fetch`. */
  readonly fetch = async (address: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof address === 'object' && 'url' in address ? address.url : address, 'http://localhost/');
    if (url.hostname === 'localhost') return ownFile(url.pathname);
    this.requests.push(url.href);
    this.onRequest?.();
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (this.connection === 'offline') throw new TypeError('Failed to fetch');
    if (this.connection === 'busy' && isRefusedWhenBusy(url.href)) return new Response('', { status: 503 });
    if (url.href.startsWith(OWN_DICTIONARY)) return this.downloaded.plainAnswer(decodeURIComponent(url.pathname.slice(1)));
    return this.fromWiktionary(url.href);
  };

  private fromWiktionary(url: string): Response {
    const known = this.recorded.get(url);
    if (known) return new Response(known[1], { status: known[0] });
    if (url.startsWith(DEFINITIONS)) return this.downloaded.answer(decodeURIComponent(url.slice(DEFINITIONS.length)).replaceAll('_', ' '));
    return pageNotFound(new URL(url).searchParams);
  }
}
