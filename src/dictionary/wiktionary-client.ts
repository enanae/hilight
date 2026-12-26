/**
 * Every request to Wiktionary goes through here, so that the app follows
 * Wikimedia's rules for API clients in one place:
 * - It says who it is. A browser may not change its User-Agent, so the app
 *   sends Wikimedia's `Api-User-Agent` header instead, with a name, a version
 *   and where to reach the maker (Wikimedia Foundation User-Agent Policy).
 *   Requests that say who sends them get far higher rate limits than
 *   anonymous ones (wikitech-l, "New global API rate limits", March 2026).
 * - It asks the MediaWiki Action API (`/w/api.php`) one request at a time, as
 *   Wikimedia's robot policy asks of anonymous clients. The REST definition
 *   endpoint may have a few at once; the callers cap those.
 */
import { type Fetched, fetchJson } from './fetch-json';
import { limiter } from '../limiter';

const ACTION_API = 'https://en.wiktionary.org/w/api.php';
/** Where Wikimedia can reach the maker: the issue tracker, which anyone can write to. */
const CONTACT = 'https://github.com/enanae/hilight/issues';

export const WIKIMEDIA_HEADERS: Readonly<Record<string, string>> = {
  'Api-User-Agent': `HiLight/${__APP_VERSION__} (${CONTACT})`,
};

const oneActionRequestAtATime = limiter(1);

/** The JSON answer of a Wiktionary URL, with the app named and Action API requests taken one at a time. */
export function fetchWiktionaryJson(url: string, signal?: AbortSignal): Promise<Fetched> {
  const request = () => fetchJson(url, signal, { ...WIKIMEDIA_HEADERS });
  return url.startsWith(ACTION_API) ? oneActionRequestAtATime(request) : request();
}
