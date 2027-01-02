// The Languages page: a table of what HiLight can do in each reading language, so readers know what to expect before
// they start. Every cell comes from languageSupport (language-support.mjs) and the measured scores in
// src/app/language-scores.ts; change those, not this page, when a language gains or loses a feature.
import { ENGLISH_NAMES, NATIVE_NAMES, list } from './language-names.mjs';

/** Extras a few languages have because of how they are written, as Features and Help describe them. */
const EXTRAS = [
  { codes: ['ja'], items: ['Words split automatically', 'Readings above the words', 'Vertical text', 'Verb endings explained one by one'] },
  { codes: ['zh'], items: ['Words split automatically', 'Pinyin, Zhuyin or both', 'Words added after verbs explained', 'Measure words with the nouns they count', 'Doubled words linked to the word inside', 'Vertical text'] },
  { codes: ['ko'], items: ['Verb endings explained one by one'] },
  { codes: ['th'], items: ['Words split automatically', 'Classifiers with the nouns they count', 'Words doubled with ๆ explained'] },
  { codes: ['vi'], items: ['Classifiers with the nouns they count', 'Family words for “you” and “I”', 'Doubled words linked to the word inside'] },
  { codes: ['id'], items: ['Words such as “bukunya” (his or her book) taken apart', 'Doubled words linked to the word inside'] },
  { codes: ['ar'], items: ['Right-to-left text', 'Words with the same spelling but different vowels told apart'] },
  { codes: ['de', 'nl', 'sv', 'nb', 'da'], items: ['Verbs in two parts, such as “aussehen” in “Sie sah müde aus”, recognised as one word'] },
  { codes: ['fi'], items: ['Long words split into parts'] },
];

/**
 * `support`: one record per language from languageSupport. `rules`: the measured thresholds a language must pass to
 * leave beta, from src/app/language-scores.ts, and `checked`, the date of the latest measurement (YYYY-MM-DD).
 */
export function languagesPage({ icon, contactFoot }, support, rules) {
  const byName = [...support].sort((a, b) => name(a.code).localeCompare(name(b.code)));
  const columns = [
    { ic: 'tab-definitions', title: 'Definitions', cell: (l) => level(l.definitions) },
    { ic: 'tab-phrase', title: 'Expressions and grammar', cell: (l) => level(l.phrases) },
    { ic: 'translate-sentence', title: 'Sentence translation', cell: (l) => (l.translation === 'yes' ? yes(`Bergamot, ${l.translationMb}&nbsp;MB`) : no('Not into English')) },
    { ic: 'tab-forms', title: 'Conjugation tables', cell: (l) => tables(l) },
    { ic: 'tab-family', title: 'Word families', cell: (l) => (l.families === 'yes' ? yes() : no()) },
    { ic: 'listen', title: 'Read aloud', cell: (l) => voice(l.voice) },
  ];
  const head = `<tr><th class="lang">Language</th>${columns.map((c) => `<th>${icon(c.ic, 20)}<span>${c.title}</span></th>`).join('')}</tr>`;
  const rows = byName.map(
    (l) => `<tr><td class="lang"><b>${name(l.code)}</b><span class="book" lang="${l.code}">${NATIVE_NAMES[l.code] ?? ''}</span></td>${columns.map((c) => `<td>${c.cell(l)}</td>`).join('')}</tr>`,
  );
  const everywhere = ['Free starter book', 'Offline dictionary', 'Words marked by how well you know them', 'Flashcards with spaced repetition', 'Fix a wrong definition'];

  return {
    title: `Supported languages: what HiLight can do in each of the ${support.length} languages`,
    description: `What works in each of the ${support.length} languages HiLight reads, from definitions and grammar to sentence translation and read aloud.`,
    body: `
<h1>Languages</h1>
<p class="lead">HiLight reads books in ${support.length} languages. Here is what it can do in each, so you know what to expect.</p>

<h2>In every language</h2>
<div class="chips everywhere">${everywhere.map((what) => `<span class="pill">${icon('check', 16)}${what}</span>`).join('')}</div>

<h2>Language by language</h2>
<div class="legend marks"><span>${yes()} Works well</span><span>${beta()} Works, with more mistakes</span><span>${no()} Not available yet</span></div>
<div class="scroll">
<table class="langs">
  ${head}
  ${rows.join('\n  ')}
</table>
</div>
<ul class="note">${notes(rules).map((line) => `<li>${line}</li>`).join('')}</ul>

<h2>Extras for some languages</h2>
<div class="pipe">
  ${EXTRAS.map(({ codes, items }) => `<div class="row extras"><h3>${list(codes.map(name))}</h3><div class="chips">${items.map((i) => `<span class="pill">${i}</span>`).join('')}</div></div>`).join('\n  ')}
</div>

${contactFoot('Is something here wrong for your language, or is there another language you would like? Let me know.')}
`,
  };

  function tables(l) {
    if (l.tables === 'unneeded') return say('No tables, since verbs don’t change form');
    if (l.tables === 'no') return no();
    return yes(l.notes.tables);
  }

  function voice(kind) {
    if (kind === 'hilight') return yes('Piper');
    if (kind === 'hilight-smaller-on-ios') return yes('Supertonic, and Piper on iPhone and iPad');
    if (kind === 'hilight-not-ios') return yes('Supertonic, not on iPhone or iPad');
    return no('Your browser’s voice only');
  }
}

/** What the marks rest on, one plain sentence or two per line, with the thresholds the app uses. */
function notes({ leastFit, mostMisleading, leastPhrasesRight, mostPhrasesMisleading, mostPhrasesMissed, checked }) {
  const date = new Date(`${checked}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return [
    `Each language is checked on new text, not on the text used to improve it. Definitions work well when at least ${leastFit} of 100 words get a definition that fits the sentence, and no more than ${mostMisleading} get a wrong one.`,
    `Expressions and grammar work well when at least ${leastPhrasesRight} of 100 marked expressions are right, no more than ${mostPhrasesMisleading} are wrong, and no more than ${mostPhrasesMissed} common ones are missed in 25 sentences.`,
    'Sentences are translated on your device into the language your device is set to, or into English when the book is in that language. Where your browser has a translator built in, that is used. Otherwise HiLight uses Bergamot, the translation models made for Firefox, downloaded once for each language.',
    'Read aloud: Piper and Supertonic are voice models that HiLight downloads and runs on your device. Every language can also be read aloud with the voice in your browser.',
    `Last checked on ${date}.`,
  ];
}

const name = (code) => ENGLISH_NAMES[code] ?? code;
const say = (text) => `<span class="s">${text}</span>`;
const yes = (text) => `<span class="y" aria-label="yes">✓</span>${text ? say(text) : ''}`;
const no = (text) => `<span class="n" aria-label="not yet">–</span>${text ? say(text) : ''}`;
const beta = () => '<span class="beta">Beta</span>';
const level = (value) => (value === 'yes' ? yes() : value === 'beta' ? beta() : no());
