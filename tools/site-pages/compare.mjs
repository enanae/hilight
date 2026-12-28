// The Compare page: where HiLight comes from, and a table against LingQ, Readlang and Vocab Tracker.
// Checked on 17 December 2026: LingQ from its own page https://www.lingq.com/blog/lingq-free-vs-premium/ (updated
// 30 November 2026: free plan 20 saved words and 5 imports, 50+ languages), Readlang from the plans on its home page
// https://readlang.com/ (free: unlimited words, 10 phrase translations a day; 100+ languages), Vocab Tracker from its Chrome Web Store
// page (account needed, flashcards with SRS, words saved on its server, 14 languages, no text-to-speech listed).
const LINGQ = 'https://www.lingq.com/';
const VOCAB_TRACKER = 'https://chromewebstore.google.com/detail/vocab-tracker/dmnblpfefmpaflamlfgmimhkmdmhlcda';

/** `languages`: every reading language, `{ code, beta }`, from src/app/language-scores.ts. */
export function comparePage({ icon, contactFoot }, languages) {
  const betaCount = languages.filter((l) => l.beta).length;
  const yes = '<span class="y" aria-label="yes">✓</span>';
  const no = '<span class="n" aria-label="no">–</span>';
  const say = (text) => `<span class="s">${text}</span>`;
  const row = (ic, what, cells) =>
    `<tr><td class="what">${icon(ic, 20)}${what}</td>${cells.map((c, i) => `<td${i === 0 ? ' class="me"' : ''}>${c}</td>`).join('')}</tr>`;
  const node = (what, name, line, me = false) =>
    `<div class="node${me ? ' me' : ''}"><span class="what">${what}</span><h3>${name}</h3><p>${line}</p></div>`;
  const arrow = `<div class="arrow">${icon('chevron-right', 28)}</div>`;

  return {
    title: 'HiLight vs LingQ, Readlang and Vocab Tracker: a free LingQ alternative',
    description: 'A free LingQ alternative for your own books. How HiLight compares with LingQ, Readlang and Vocab Tracker on price, account, flashcards and languages.',
    body: `
<h1>A free LingQ alternative for your own books</h1>
<p class="lead">Learn through comprehensible input with your own books: EPUB, PDF, Kindle, text files or subtitles. Inspired by LingQ and the free Vocab Tracker extension, with no account needed.</p>
<div class="line">
  ${node('Language learning app · since 2007', `<a href="${LINGQ}">LingQ</a>`, 'Import texts and track every word until you know it.')}
  ${arrow}
  ${node('Free browser extension', `<a href="${VOCAB_TRACKER}">Vocab Tracker</a>`, 'A free Chrome extension that does the same on any website.')}
  ${arrow}
  ${node('Free web app · this site', 'HiLight', 'Does the same for your own books, with definitions and flashcards.', true)}
</div>

<h2>HiLight vs LingQ, Readlang and Vocab Tracker</h2>
<table>
  <tr><th></th><th class="me">HiLight</th><th>LingQ</th><th>Readlang</th><th>Vocab Tracker</th></tr>
  ${row('check', 'Price', [say('Free'), say('Free plan: 20 saved words and 5 imports; paid plans'), say('Free plan: 10 phrase translations a day; paid plans'), say('Free')])}
  ${row('account', 'Account required', [say('No'), say('Yes'), say('Yes'), say('Yes')])}
  ${row('open-book', 'Import EPUB books', [yes, yes, yes, no])}
  ${row('open-book', 'Import PDF and Kindle books', [yes, yes, no, no])}
  ${row('open-book', 'Import text and subtitle files', [yes, yes, say('Text files only'), no])}
  ${row('highlighter', 'Words marked by how well you know them', [yes, yes, no, yes])}
  ${row('tab-definitions', 'Dictionary lookup', [yes, yes, yes, yes])}
  ${row('search', 'Browser extension', [no, yes, yes, yes])}
  ${row('practice', 'Flashcards (spaced repetition)', [yes, yes, yes, yes])}
  ${row('to-device', 'Sync across devices', [no, yes, yes, say('Words saved to your account')])}
  ${row('listen', 'Text-to-speech', [say('Words and phrases'), say('Full texts'), say('Full texts, paid plan'), say('Not listed')])}
  ${row('language', 'Languages', [say(betaCount ? `${languages.length} (${betaCount} in beta)` : `${languages.length}`), say('50+'), say('100+'), say('14')])}
</table>
<p class="note">Checked in December 2026. Prices and plans change; tell me if something here is out of date.</p>

<div class="pick">
  <div class="card"><h3>${icon('open-book')}Choose HiLight if you…</h3><ul><li>read your own books (EPUB, PDF, Kindle, text files or subtitles)</li><li>want it free, with no account and no limits</li><li>read on one device only</li></ul><p><a href="../features/">See all of HiLight’s features</a></p></div>
  <div class="card"><h3>${icon('search')}Choose another app if you…</h3><ul><li>read web articles or watch videos</li><li>need sync across devices</li><li>want full texts read aloud</li></ul></div>
</div>
${contactFoot('Switching from one of these and missing a feature? Send a feature request.', false)}
`,
  };
}
