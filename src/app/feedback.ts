/**
 * Where readers write to the maker, both on the app's GitHub repository:
 * a discussion for a hello, a thank-you or a question (GitHub Discussions,
 * "Say hello" category), and an issue for something that does not work,
 * with the app's version filled in so a report says which build it is about.
 */
const REPOSITORY = 'https://github.com/enanae/hilight';

export const SAY_HELLO_URL = `${REPOSITORY}/discussions/new?category=say-hello`;

export const REPORT_PROBLEM_URL = `${REPOSITORY}/issues/new?${new URLSearchParams({ body: `\n\n---\nHiLight ${__APP_VERSION__}` })}`;
