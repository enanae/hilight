/**
 * Where readers send feedback: a new issue on the app's repository, with the
 * app's version filled in so a report says which build it is about.
 */
const REPOSITORY = 'https://github.com/enanae/hilight';

export const FEEDBACK_URL = `${REPOSITORY}/issues/new?${new URLSearchParams({ body: `\n\n---\nHiLight ${__APP_VERSION__}` })}`;
