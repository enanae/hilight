// The Features page: what HiLight does today, then the roadmap. Every card names something the app has now;
// check the app's code before adding one.
import { ENGLISH_NAMES, NATIVE_NAMES, list } from './language-names.mjs';

const READING_LOG_DAYS = [2, 3, 5, 9, 10, 11, 15, 17, 18];

/**
 * `languages`: every reading language, `{ code, beta, phraseHelp }`, from src/app/language-scores.ts. `support`: what
 * each language has, from language-support.mjs, for the counts on the tables and word families cards.
 */
export function featuresPage({ icon, feature, contactFoot, starFoot }, languages, support) {
  const countWith = (feature) => support.filter((l) => l[feature] === 'yes').length;
  const tested = languages.filter((l) => !l.beta);
  const beta = languages.filter((l) => l.beta);
  // Only the languages that pass the rule for expression and grammar help (hasPhraseHelp), by English name.
  const phraseHelp = languages.filter((l) => l.phraseHelp).map((l) => ENGLISH_NAMES[l.code] ?? l.code);
  const chip = (l) => `<span class="chip book" lang="${l.code}">${NATIVE_NAMES[l.code] ?? l.code}${l.beta ? ' <small>Beta</small>' : ''}</span>`;
  const pill = (text, extra = '') => `<span class="pill"${extra}>${text}</span>`;
  const swatch = (bg, ring = false) =>
    `<i style="width:34px;height:44px;border-radius:5px;background:${bg}${ring ? ';box-shadow:inset 0 0 0 1px var(--border)' : ''}"></i>`;
  const levelSample = (bg) => `<span style="background:${bg};border-radius:3px;padding:0 2px">Aa</span>`;

  const cards = [
    { ic: 'open-book', title: 'Open your own books', line: 'Open your own EPUB, PDF or Kindle books, text files or subtitles, or start with a free book in your language.', vis: '<div class="cover">Cuentos</div><div class="cover b">Histoires</div>' },
    { ic: 'highlighter', title: 'Words marked by how well you know them', line: 'Unknown words are underlined, words you are learning are highlighted, and words you know are left plain, so you see at a glance what you know.', vis: '<span class="book" style="font-size:20px"><span class="u">perro</span> &nbsp;<span class="l">mesa</span> &nbsp;el</span>' },
    { ic: 'tab-definitions', title: 'Look up any word', line: 'Tap a word on a phone, or click it on a laptop, to see its definition from Wiktionary or a dictionary you choose.', vis: '<div class="mini"><b class="book">perro</b>dog</div>' },
    { ic: 'translate-sentence', title: 'Sentence translation', line: 'Translate the whole sentence. When your browser supports it, the translation happens on your device.', vis: '<div class="mini" style="font-size:13px"><span class="book" style="font-size:15px;color:var(--text)">Mi hermana está durmiendo.</span><br/>My sister is sleeping.</div>' },
    { ic: 'listen', title: 'Pronunciation', line: 'Hear a word or phrase read aloud, with the voice in your browser or a voice you download in HiLight. You can also have each word read aloud as soon as you open it.', vis: pill(`${icon('play', 16)}<span class="book">perro</span>`, ' style="display:inline-flex;gap:6px;align-items:center"') },
    { ic: 'lists', title: 'Save words and phrases', line: 'Save single words, or select several words to save a phrase.', vis: '<div class="mini"><b class="book"><span class="l">echar de menos</span></b>to miss</div>' },
    phraseHelp.length && { ic: 'tab-phrase', title: 'Expressions and grammar', line: `Common expressions are marked as one, with a definition for the whole expression, and grammar such as “tener que” + verb is explained. Give a grammar pattern a level, as you would a word. This works well in ${list(phraseHelp)}. In the other languages it is still in beta, so some expressions are missed or explained wrongly.`, vis: '<span class="book" lang="es" style="font-size:19px">Ella <span class="l">tiene que</span> irse.</span>' },
    { ic: 'sort', title: 'Most common words in the book', line: 'Before you start a book, go through the most common words in it and mark the ones you already know.', vis: '<div class="mini"><b class="book">casa</b></div><span class="pill">Unknown</span><span class="pill">Learning</span><span class="pill ink">Known</span>' },
    { ic: 'practice', title: 'Flashcards with spaced repetition', line: 'Review your saved words. Each time you get a word right, you see it again after a longer wait: 1, 3, 7, 16, then 35 days. You see a word you miss again in your next session.', vis: '<div class="dots"><span><i class="dot" style="background:#cfc6b4"></i>Pick the definition</span><span><i class="dot" style="background:#9d927c"></i>Remember the definition</span><span><i class="dot" style="background:#6f6553"></i>Pick the word</span><span><i class="dot" style="background:var(--text)"></i>Remember the word</span></div>' },
    { ic: 'tab-forms', title: 'Verb conjugation tables', line: `See all forms of a word, with the ones you have seen in your books marked. Available for ${countWith('tables')} languages, including Spanish, French, German, Japanese and Korean.`, vis: '<div class="mini" style="font-size:13px"><b class="book" style="font-size:15px">hablar</b> hablo · hablas · <span class="l book">habla</span></div>' },
    { ic: 'tab-family', title: 'Word families and etymology', line: `See related words and, for many words, where they come from. Available for ${countWith('families')} languages, including Spanish, German, Japanese, Korean and Norwegian.`, vis: '<div class="mini" style="font-size:13px"><b class="book" style="font-size:16px">hacer</b> deshacer · rehacer · <span class="l book">satisfacer</span></div>' },
    { ic: 'vocabulary', title: 'Vocabulary list', line: 'See all the words you have saved, from every book, in one list, and how many words you know. Search for a word by spelling, pronunciation or English definition.', vis: '<div class="levelbar"><i style="flex:46;background:var(--known)"></i><i style="flex:14;background:var(--learning-bg)"></i><i style="flex:40;background:#d9cff5"></i></div><div class="counts"><span><b style="color:var(--known)">1,240</b> known</span><span><b style="color:var(--learning)">380</b> learning</span></div>' },
    { ic: 'reading-log', title: 'Reading log', line: 'See which new words you saw each time you read.', vis: `<div class="cal">${Array.from({ length: 21 }, (_, i) => `<i${READING_LOG_DAYS.includes(i) ? ' class="r"' : ''}></i>`).join('')}</div>` },
    { ic: 'tab-word', title: 'Japanese, Korean and Chinese', line: 'Text is split into words automatically, with readings for Japanese and pinyin for Chinese. The endings on Japanese and Korean verbs, and the words added after Chinese verbs, are explained one by one.', vis: '<div class="mini"><b class="book">食べなかった</b> → 食べる</div>' },
    { ic: 'highlighter', title: 'Custom word levels', line: 'Use up to six levels, and choose their names and colours.', vis: `<span class="book" style="font-size:19px;display:flex;gap:10px"><span class="u">Aa</span>${levelSample('#f8d7c8')}<span class="l">Aa</span>${levelSample('#d4ecd9')}<span>Aa</span></span>` },
    { ic: 'dark', title: 'Dark mode and sepia', line: 'Read in light, sepia or dark mode, and change the text size and line spacing. If a Japanese or Chinese book is made with vertical text, you can read it that way.', vis: `<span style="display:flex;gap:8px">${swatch('#fbfaf7', true)}${swatch('#f4ecd8')}${swatch('#26262b')}</span>` },
    { ic: 'reference', title: 'Parallel text on a laptop', line: 'Open a translation (EPUB or PDF) next to your book.', vis: '<span style="display:flex;gap:6px"><span class="mini book" style="font-size:13px">El perro…</span><span class="mini book" style="font-size:13px">The dog…</span></span>' },
    { ic: 'tab-keys', title: 'Keyboard shortcuts', line: 'Turn pages, look up words and mark them without using the mouse.', vis: '<span style="display:flex;gap:6px;align-items:center"><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>Space</kbd><kbd>→</kbd></span>' },
    { ic: 'add-square', title: 'Install as an app', line: 'Add HiLight to your home screen or dock, and open it like any other app.', vis: ['iPhone', 'Android', 'Mac', 'Windows'].map((p) => pill(p)).join('') },
    { ic: 'offline', title: 'Look up words offline', line: 'Download a dictionary for the language you read, and look up words with no internet connection. Word families and conjugation tables work offline too, once you have opened them online.', vis: '<div class="mini"><b class="book">ventana</b>window</div>' + pill(`${icon('import', 16)}Spanish dictionary`, ' style="display:inline-flex;gap:6px;align-items:center"'), size: 'fill' },
    { ic: 'language', title: `${languages.length} languages`, line: beta.length ? `Read books in ${languages.length} languages. ${tested.length} are well tested. ${beta.length === 1 ? `${ENGLISH_NAMES[beta[0].code]} is still in beta, so definitions in ${ENGLISH_NAMES[beta[0].code]} are wrong more often.` : `${beta.length} are in beta, so definitions in them are wrong more often.`} <a href="../languages/">See what works in each language</a>` : `Read books in ${languages.length} languages, all well tested. <a href="../languages/">See what works in each language</a>`, vis: `<div class="chips">${[...tested, ...beta].map(chip).join('')}</div>`, size: 'full' },
    { ic: 'offline', title: 'Works offline, no account needed', line: 'Your books and words are stored on your device. Words from your book are sent to Wiktionary to look up definitions. <a href="../privacy/">Read more about privacy</a>', vis: ['Free', 'No account', 'No ads', 'Works offline', 'Backup and restore'].map((p) => pill(p)).join(''), size: 'full' },
  ];
  // The card marked 'fill' fills the rest of the small cards' last row of three, so that no cell is left empty beside it
  // before the full-width cards on a laptop (17 Dec 2026: alone between two of them, it left two empty cells).
  const shown = cards.filter(Boolean);
  const fill = shown.findIndex((card) => card.size === 'fill');
  if (fill >= 0) {
    const SPAN = { wide: 2, full: 3 };
    // The cells already taken in the row the card starts in, as the grid places the cards before it.
    const taken = shown.slice(0, fill).reduce((col, card) => {
      const span = SPAN[card.size] ?? 1;
      return (col + span > 3 ? span : col + span) % 3;
    }, 0);
    shown[fill] = { ...shown[fill], size: { 0: 'full', 1: 'wide', 2: undefined }[taken] };
  }

  const roadmap = [
    beta.length
      ? { ic: 'language', title: 'Fewer languages in beta', line: 'Each language is checked again on new text and taken out of beta once the definitions in it are good enough.', state: 'planned' }
      : { ic: 'language', title: 'Definitions that fit the sentence more often', line: 'Each language is checked again on new text, and definitions that do not fit the sentence are corrected.', state: 'planned' },
    { ic: 'to-device', title: 'Sync across devices', line: 'Have the same words on your phone and your computer.', state: 'think' },
    { ic: 'tab-reading', title: 'Vocabulary per book', line: 'See which words you learned from each book.', state: 'think' },
    { ic: 'share', title: 'Anki export', line: 'Export your saved words and phrases to Anki.', state: 'far' },
    { ic: 'settings', title: 'Theme gallery', line: 'Make your own colour themes for HiLight, share them, and use themes other readers have made.', state: 'far' },
  ];
  const STATES = { planned: 'Planned', think: 'Under consideration', far: 'Later' };
  const row = ({ ic, title, line, state }) =>
    `<div class="row"><div class="ic" style="width:40px;height:40px;border-radius:12px;background:var(--fill);display:grid;place-items:center">${icon(ic)}</div><div><h3>${title}</h3><p>${line}</p></div><span class="state ${state}">${STATES[state]}</span></div>`;

  return {
    title: 'Features: a free e-book reader for learning languages | HiLight',
    description: 'HiLight features: words marked by how well you know them, a pop-up dictionary, flashcards with spaced repetition, and a vocabulary list. Free, with no account.',
    body: `
<section class="hero">
  <div>
    <h1>Features</h1>
    <p class="lead">A free e-book reader for learning a language through comprehensible input and extensive reading, like LingQ: words marked by how well you know them, a definition for any word, and flashcards with spaced repetition.</p>
  </div>
  <div class="sample">
    <p class="book" lang="es">El <span class="u">perro</span> duerme bajo la <span class="l">mesa</span> de la <span class="u">cocina</span>.</p>
    <div class="key"><span><span class="book u">perro</span>unknown</span><span><span class="book l">mesa</span>learning</span><span><span class="book">el</span>known</span></div>
  </div>
</section>

<div class="grid">
  ${shown.map(feature).join('\n  ')}
</div>

<h2 id="roadmap">Roadmap</h2>
<div class="legend">${Object.entries(STATES).map(([k, v]) => `<span class="state ${k}">${v}</span>`).join('')}</div>
<div class="pipe">
  ${roadmap.map(row).join('\n  ')}
</div>

${contactFoot('HiLight is a hobby project made by one person. Is there a feature you would like, or did you find a bug?')}
${starFoot()}
`,
  };
}
