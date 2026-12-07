// The Help page: how to open a book, what the highlights mean, how to look up and mark words, flashcards, keyboard
// shortcuts, installing the app and backups. Say only what the app does now (see HelpModal.tsx, the practice
// schedule in src/practice/schedule.ts and the shortcuts, which are read from src/app/shortcuts.ts).
export function helpPage({ icon, section, contactFoot }, shortcuts) {
  const parts = [
    { id: 'import-epub', ic: 'open-book', title: 'How to import an EPUB book', body: importBook() },
    { id: 'highlights', ic: 'tab-context', title: 'Word highlights and levels', body: highlights() },
    { id: 'look-up', ic: 'tab-definitions', title: 'Look up and mark words', body: lookUp() },
    { id: 'flashcards', ic: 'practice', title: 'Flashcards and spaced repetition', body: flashcards() },
    { id: 'keyboard-shortcuts', ic: 'tab-keys', title: 'Keyboard shortcuts', body: keys(shortcuts) },
    { id: 'install', ic: 'add-square', title: 'Install HiLight as an app', body: install() },
    { id: 'backup', ic: 'back-up', title: 'Backup and restore', body: backup() },
  ];
  return {
    title: 'Help: how to read EPUB books and learn words with HiLight',
    description: 'How to import an EPUB book, look up and mark words, use flashcards with spaced repetition, keyboard shortcuts, and install HiLight as an app.',
    body: `
<h1>Help</h1>
<p class="lead">How to read a book in HiLight, look up words and practise them.</p>
<nav class="toc" aria-label="On this page">${parts.map((p) => `<a href="#${p.id}">${icon(p.ic, 20)}${p.title}</a>`).join('')}</nav>
${parts.map(section).join('\n')}
${contactFoot('Something wrong, or missing?')}
`,
  };
}

function importBook() {
  return `<ol class="steps">
  <li>Open HiLight and choose the language you are learning.</li>
  <li>Tap <b>Open an epub</b> and pick an EPUB file, or drop it on the page. No book yet? Start with the free public-domain book HiLight offers.</li>
  <li>Your books stay on your device. HiLight opens each one where you stopped.</li>
</ol>`;
}

function highlights() {
  const look = (sample, name, says) => `<li><span class="book">${sample}</span><span><b>${name}</b>: ${says}</span></li>`;
  return `<p>Every word in the book shows how well you know it.</p>
<ul class="looks" lang="es">
  ${look('<span class="u">perro</span>', 'Unknown', 'underlined until you mark it')}
  ${look('<span class="l">mesa</span>', 'Learning', 'highlighted')}
  ${look('casa', 'Known', 'plain text')}
  ${look('<span class="ig">Marta</span>', 'Ignored', 'a name or a word in another language, dotted and not counted')}
  ${look('<span class="ph">echar de menos</span>', 'A saved phrase', 'one mark under all its words')}
</ul>
<p>You can add levels between Learning and Known, up to six in all, and choose their names and colours in Settings.</p>`;
}

function lookUp() {
  return `<div class="ways">
  <div class="card"><h3>On a phone or tablet</h3><ul>
    <li>Tap a word for its definition.</li>
    <li>Long-press a word and slide up to pick its level.</li>
    <li>Long-press and slide along the line to select a phrase.</li>
    <li>Prefer a tap to mark the word? Change it in Settings.</li>
  </ul></div>
  <div class="card"><h3>On a laptop</h3><ul>
    <li>Click a word to change its level.</li>
    <li>Right-click a word for its definition.</li>
    <li>Drag across several words to select a phrase.</li>
    <li>Or use the keyboard shortcuts below.</li>
  </ul></div>
</div>
<p>Definitions come from Wiktionary. In a word's definition you also find its other forms, a button to hear it and, in Spanish, Korean and Norwegian, its word family.</p>`;
}

function flashcards() {
  return `<p>Practice shows the words and phrases you are learning as flashcards, in three steps:</p>
<ol class="steps">
  <li><b>Recognise</b>: pick the right definition out of three.</li>
  <li><b>Remember</b>: recall the definition yourself.</li>
  <li><b>Produce</b>: recall the word from its definition.</li>
</ol>
<p>A right answer moves a word up a step and a wrong one moves it down. Each word comes back after 1, 3, 7, 16 or 35 days (spaced repetition). Practice never changes a word's level by itself: it suggests the next level once you are ready.</p>`;
}

function keys(shortcuts) {
  const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<p>On a laptop, HiLight can be used without the mouse.</p>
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
    <li>The Home Screen app starts empty. To bring your words and books along, save a backup in Safari first and open it in the app.</li>
  </ol></div>
  <div class="card"><h3>Android, Mac and Windows</h3><ol class="steps">
    <li>Open HiLight in Chrome or Edge.</li>
    <li>Choose <b>Install app</b> in the browser's menu or address bar.</li>
    <li>HiLight then opens in its own window and works offline.</li>
  </ol></div>
</div>`;
}

function backup() {
  return `<p>Your words and books are kept in your browser on this device only. Save a backup file now and then, so that you can restore it after clearing the browser or on a new device.</p>
<ol class="steps">
  <li>On the start page, open <b>Backups</b> and save a backup file.</li>
  <li>To restore, open the file there. HiLight shows what will change before it changes anything.</li>
</ol>`;
}
