/**
 * Where readers write to the maker, both on the app's GitHub repository:
 * a discussion for a hello, a thank-you or a question (GitHub Discussions,
 * "Say hello" category), and an issue for something that does not work,
 * with the app's version filled in so a report says which build it is about.
 */
const REPOSITORY = 'https://github.com/enanae/hilight';

/** What each version holds, in plain English (docs/release-notes.md), headed by the version in package.json. */
export const RELEASE_NOTES_URL = `${REPOSITORY}/blob/main/docs/release-notes.md`;

/** The repository's own page, where its Star button is: GitHub has no address that stars it directly. */
export const STAR_URL = REPOSITORY;

export const SAY_HELLO_URL = `${REPOSITORY}/discussions/new?category=say-hello`;

export const REPORT_PROBLEM_URL = `${REPOSITORY}/issues/new?${new URLSearchParams({ body: `\n\n---\nHiLight ${__APP_VERSION__}` })}`;

/** A new issue about one thing, its title and what the reader saw filled in, with the app's version under them. */
export function reportProblemUrl(title: string, lines: readonly string[]): string {
  return `${REPOSITORY}/issues/new?${new URLSearchParams({ title, body: [...lines, '', '---', `HiLight ${__APP_VERSION__}`].join('\n') })}`;
}
