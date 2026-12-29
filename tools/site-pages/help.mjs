// The Help page: how to open a book, what the highlights mean, how to look up and mark words, flashcards, keyboard
// shortcuts, installing the app and backups. Say only what the app does now (see HelpModal.tsx, the practice
// schedule in src/practice/schedule.ts and the shortcuts, which are read from src/app/shortcuts.ts).
import { ENGLISH_NAMES, list } from './language-names.mjs';
import { REPOSITORY } from './parts.mjs';

/** The same page as Release notes in the app's own Help (RELEASE_NOTES_URL, src/app/feedback.ts). */
const RELEASE_NOTES_URL = `${REPOSITORY}/blob/main/docs/release-notes.md`;

/**
 * `languages`: every reading language, `{ code, beta }`, from src/app/language-scores.ts. `support`: what each language
 * has, from language-support.mjs, for the count of languages with word families.
 */
export function helpPage({ icon, section, contactFoot, starFoot }, shortcuts, languages, support) {
  const parts = [
    { id: 'import-epub', ic: 'open-book', title: 'How to open a book', body: importBook() },
    { id: 'languages', ic: 'language', title: 'Which languages work best', body: whichLanguages(languages) },
    { id: 'highlights', ic: 'highlighter', title: 'Word highlights and levels', body: highlights() },
    { id: 'look-up', ic: 'tab-definitions', title: 'Look up and mark words', body: lookUp(support.filter((l) => l.families === 'yes').length) },
    { id: 'flashcards', ic: 'practice', title: 'Flashcards and spaced repetition', body: flashcards() },
    { id: 'keyboard-shortcuts', ic: 'tab-keys', title: 'Keyboard shortcuts', body: keys(shortcuts) },
    { id: 'install', ic: 'add-square', title: 'Install HiLight as an app', body: install() },
    { id: 'offline', ic: 'offline', title: 'Read offline', body: offline() },
    { id: 'backup', ic: 'back-up', title: 'Backup and restore', body: backup() },
    { id: 'updates', ic: 'refresh', title: 'Update HiLight', body: updates() },
  ];
  return {
    title: 'Help: how to read books and learn words with HiLight',
    description: 'How to open a book (EPUB, PDF, Kindle, text or subtitles), look up and mark words, practise with flashcards, use shortcuts and install HiLight as an app.',
    body: `
<h1>Help</h1>
<p class="lead">How to read a book in HiLight, look up words, and practise them.</p>
<nav class="toc" aria-label="On this page">${parts.map((p) => `<a href="#${p.id}">${icon(p.ic, 20)}${p.title}</a>`).join('')}</nav>
${parts.map(section).join('\n')}
${contactFoot('Is something wrong or missing here?')}
${starFoot()}
`,
  };
}

function importBook() {
  return `<ol class="steps">
  <li>Open HiLight and choose the language you are learning.</li>
  <li>Choose <b>Open a book</b> and pick a book file. On a laptop, you can also drop the file on the page. No book yet? Start with the free book HiLight offers.</li>
  <li>HiLight opens EPUB and PDF books, Kindle books (MOBI, AZW3) that are not locked, plain text files (.txt) and subtitles (.srt, .vtt). A PDF needs real text: scanned pages are only pictures of text.</li>
  <li>Your last six books are kept on your device. HiLight remembers where you stopped in every book you open.</li>
</ol>`;
}

function whichLanguages(languages) {
  const names = (beta) => list(languages.filter((l) => l.beta === beta).map((l) => ENGLISH_NAMES[l.code] ?? l.code));
  const tested = languages.filter((l) => !l.beta).length;
  const beta = languages.length - tested;
  const betaPart = beta
    ? `<p>${beta === 1 ? `${names(true)} is still in beta. It works, but definitions in ${names(true)} are wrong more often.` : `The other ${beta} are in beta: ${names(true)}. They work, but definitions in them are wrong more often.`}</p>`
    : '';
  const checked = beta
    ? 'Each language is checked again on new text and taken out of beta once the definitions in it are good enough.'
    : 'Each language is checked again on new text, and definitions that do not fit the sentence are corrected.';
  return `<p>HiLight reads books in ${languages.length} languages. In ${beta ? `${tested} of them` : 'all of them'}, the first definition HiLight shows fits the sentence for at least 8 words in 10: ${names(false)}.</p>
${betaPart}
<p>If a definition is wrong, choose <b>Fix</b> in the word panel to pick a better one.</p>
<p>${checked} <a href="../languages/">See what works in each language</a></p>`;
}

function highlights() {
  const look = (sample, name, says) => `<li><span class="book">${sample}</span><span><b>${name}</b>: ${says}</span></li>`;
  return `<p>Each word is marked to show how well you know it.</p>
<ul class="looks" lang="es">
  ${look('<span class="u">perro</span>', 'Unknown', 'underlined, until you mark it')}
  ${look('<span class="l">mesa</span>', 'Learning', 'highlighted in yellow')}
  ${look('casa', 'Known', 'no highlight')}
  ${look('<span class="ig">Marta</span>', 'Ignored', 'names and words in other languages, shown with a dotted underline and left out of your word counts')}
  ${look('<span class="ph">echar de menos</span>', 'Saved phrase', 'the whole phrase is marked as one, in the colour and look of its level')}
</ul>
<p>You can add levels between Learning and Known, up to six in all, and choose their names and colours in Settings.</p>`;
}

function lookUp(withFamilies) {
  return `<div class="ways">
  <div class="card"><h3>On a phone or tablet</h3><ul>
    <li>Tap a word for its definition.</li>
    <li>Long-press a word and slide up to pick its level.</li>
    <li>Long-press and slide along the line to select a phrase.</li>
    <li>You can change this in Settings, so that tapping a word marks it instead.</li>
  </ul></div>
  <div class="card"><h3>On a laptop</h3><ul>
    <li>Click a word for its definition.</li>
    <li>Right-click a word to change the level.</li>
    <li>Drag across several words to select a phrase.</li>
    <li>You can change this in Settings, so that clicking a word marks it instead.</li>
    <li>Or use the keyboard shortcuts below.</li>
  </ul></div>
</div>
<p>Definitions come from Wiktionary. With each definition you also find the other forms of the word, a button to hear it and, in ${withFamilies} languages, the word family.</p>
<p>To mark many words quickly, open the ⋯ menu and choose <b>Sort words</b>. You can go through the most common words in the book, or the words you read past without marking. You see one word at a time, in a sentence from the book, and choose a level for it. Then you see the next word at once, and the word you just marked is shown above it, with the definition.</p>`;
}

function flashcards() {
  return `<p>Practice shows the words and phrases you are learning as flashcards, in up to four steps. Above each card you see what to do:</p>
<ol class="steps">
  <li><b>Pick the definition</b>: choose the right one out of three.</li>
  <li><b>Remember the definition</b>: think of it yourself, then check it.</li>
  <li><b>Pick the word</b>: choose the form of the word that fits the sentence, out of three. This step is left out for phrases, and for words in some languages.</li>
  <li><b>Remember the word</b>: think of the word when you see the definition.</li>
</ol>
<p>When you answer correctly, the word is moved on to the next step; when you get it wrong, it is moved back a step. Each time you get a word right, you see it again after a longer wait: 1, 3, 7, 16, then 35 days (spaced repetition). You see a word you miss again in your next session. When a word reaches the step of the next level, it is moved up to that level, and after a miss it can be moved down one. If you would rather choose each new level yourself, turn off Let Practice move words between levels in Settings, on the Study page.</p>
<p>You can also start practising from Home. When you have words to practise, press the button under Practice, such as <b>Practise 20 words</b>. You get words that are due, new words you marked while reading, or both. When you are done for today, you see some of the words due tomorrow, and you can still practise more.</p>`;
}

function keys(shortcuts) {
  const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<p>On a computer, you can use HiLight without the mouse.</p>
<div class="ways">${shortcuts
    .map(
      ({ section, keys: list }) =>
        `<div class="card"><h3>${section}</h3><table class="keys">${list
          .map(({ label, help }) => `<tr><td><kbd>${escape(label)}</kbd></td><td>${escape(help)}</td></tr>`)
          .join('')}</table></div>`,
    )
    .join('')}</div>`;
}

function install() {
  return `<div class="ways">
  <div class="card"><h3>iPhone and iPad</h3><ol class="steps">
    <li>Open HiLight in Safari.</li>
    <li>Tap Share, then <b>Add to Home Screen</b>.</li>
    <li>The Home Screen app does not share your words and books with Safari. To move them over, save a backup file in Safari first, then open it in the Home Screen app.</li>
  </ol></div>
  <div class="card"><h3>Android, Mac and Windows</h3><ol class="steps">
    <li>Open HiLight in Chrome or Edge.</li>
    <li>Choose <b>Install app</b> in the browser's menu or address bar.</li>
    <li>HiLight then opens in its own window and also works offline.</li>
  </ol></div>
</div>`;
}

function offline() {
  return `<p>After you have opened HiLight once, you can read your books without an internet connection.</p>
<p>To look up words offline too, download the dictionary for your language first: open <b>Settings</b>, go to <b>Data</b>, and find it under <b>Downloads</b>.</p>`;
}

function updates() {
  return `<p>When a new version is ready, you see a message with the button <b>Reload to update</b>. If you do not press it, you get the new version after you have closed HiLight in every tab and window and opened it again.</p>
<p>Your words and books are kept when you update. HiLight also makes a backup of your words just before each update. You can find these in <b>Backups</b>, under <b>Before each update</b>.</p>
<p>You can see which version you have in HiLight: open <b>Help</b> and go to <b>Your words</b>. <a href="${RELEASE_NOTES_URL}">See what is new in each version</a></p>`;
}

function backup() {
  return `<p>Your words and books are stored in your browser on this device only. Save a backup file from time to time. It holds your words, your books and your place in each book, so you can get them back if you clear your browser data, or move them to a new device.</p>
<ol class="steps">
  <li>Open <b>Backups</b> from the ⋯ menu in a book, or from Home, and press <b>Back up now</b>.</li>
  <li>To restore, press <b>Restore from backup</b> in Backups and choose the file. HiLight shows you what will change before anything is changed.</li>
</ol>
<p>Read more about what is stored on your device on the <a href="../privacy/">Privacy</a> page.</p>`;
}
