#!/usr/bin/env node
/**
 * Draws the language scorecard page from a run's scorecard.json (build.mjs): a table with a row per language and a
 * cell per thing a reader meets, coloured from weak to strong, the three weakest columns per language and the story
 * each goes to, and how every column was measured.
 *
 *   node tools/language-scorecard/page.mjs <run folder> <out.html>
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [run, out] = process.argv.slice(2);
if (!run || !out) throw new Error('usage: page.mjs <run folder> <out.html>');
const card = JSON.parse(readFileSync(`${run}/scorecard.json`, 'utf8'));
const esc = (s) => String(s).replace(/[&<>"']/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const COLUMNS = [
  ['split', 'Words split right', 'Share of the first page\'s 230 different words with no split slip. Words the dictionary lacks were read one by one to tell a slip from a name, a compound or a gap.'],
  ['definition', 'Definition', 'Share of the first page\'s words that get a definition: their own, or their dictionary form\'s, trying the app\'s fallback rules. Where a person judged the fit, the colour is the share that fits.'],
  ['phrases', 'Phrases with an entry', 'Of about 20 phrases a reader would pick on the first page, the share whose own dictionary entry the app finds. A phrase without one can only show a translation.'],
  ['forms', 'Form table', 'Share of Practice cards that get the Choose step (pick the right form), for a reader who saved the book\'s 150 most common words.'],
  ['family', 'Word family', 'Share of the starter book\'s words that open a word family on the Family tab.'],
  ['history', 'Word history', 'Share of the first page\'s words with a word history, their own or their dictionary form\'s.'],
  ['translation', 'Sentence translation', 'Whether a translation model for the language is hosted, so sentences can be translated on the device.'],
  ['starter', 'Starter book', 'A free book in today\'s spelling, at a learner\'s level, with its credits kept out of the words to mark.'],
  ['font', 'Book font', 'The font the book is set in.'],
  ['listen', 'Listen voice', 'A voice that reads the word or sentence aloud.'],
  ['direction', 'Right to left, vertical', 'Arabic read right to left; Japanese and Chinese in vertical lines.'],
];
const NAMES = Object.fromEntries(COLUMNS.map(([k, n]) => [k, n]));
const STORY_TEXT = {
  A2: 'A2, fitting definitions (days 4 to 7)',
  A3: 'A3, phrases in every language (days 9 to 12)',
  A4: 'A4, words split where readers expect (days 13 to 17)',
  A5: 'A5, a good starter book for every language (days 19 to 21)',
  later: 'After launch, or when a lane runs ahead',
};

const tone = (v) => (v === null || v === undefined ? 'none' : v >= 95 ? 't5' : v >= 85 ? 't4' : v >= 70 ? 't3' : v >= 50 ? 't2' : 't1');
const rows = card.rows;
const weakSet = (row) => new Set(row.weakest.map((w) => w.column));

const table = `<table class="grid"><thead><tr><th scope="col">Language</th>${COLUMNS.map(([, n, d]) => `<th scope="col" title="${esc(d)}">${esc(n)}</th>`).join('')}</tr></thead><tbody>${rows
  .map((r) => `<tr><th scope="row"><a href="#${esc(r.code)}">${esc(r.name)}</a> <span class="code">${esc(r.code)}</span></th>${COLUMNS.map(([k]) => {
    const c = r.cells[k];
    return `<td class="${tone(c.value)}${weakSet(r).has(k) ? ' weak' : ''}" title="${esc(c.note)}">${esc(c.text)}</td>`;
  }).join('')}</tr>`)
  .join('')}</tbody></table>`;

const byStory = {};
for (const r of rows) for (const w of r.weakest) (byStory[w.story] ??= []).push({ r, w });
const stories = Object.keys(STORY_TEXT).filter((s) => byStory[s]).map((s) => {
  const groups = {};
  for (const { r, w } of byStory[s]) (groups[w.column] ??= []).push(`${r.name}${w.why === 'not judged yet' ? ' (not judged yet)' : ''}`);
  return `<section class="story"><h3>${esc(STORY_TEXT[s])}</h3>${Object.entries(groups).map(([col, langs]) => `<p><b>${esc(NAMES[col])}:</b> ${esc(langs.join(', '))}.</p>`).join('')}</section>`;
}).join('');

const details = rows.map((r) => `<details id="${esc(r.code)}"><summary><span>${esc(r.name)}</span><span class="weakline">Weakest: ${esc(r.weakest.map((w) => NAMES[w.column].toLowerCase()).join(', ') || 'none')}</span></summary><table class="stack"><thead><tr><th>Column</th><th>Result</th><th>What it rests on</th></tr></thead><tbody>${COLUMNS.map(([k, n]) => {
  const c = r.cells[k];
  return `<tr><td>${esc(n)}</td><td><span class="chip ${tone(c.value)}">${esc(c.text)}</span></td><td>${esc(c.note)}</td></tr>`;
}).join('')}</tbody></table></details>`).join('');

const method = COLUMNS.map(([, n, d]) => `<dt>${esc(n)}</dt><dd>${esc(d)}</dd>`).join('');
const targets = Object.entries(card.targets).map(([k, t]) => `${NAMES[k]} ${t.target}%`).join(', ');

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Language scorecard</title>
<meta name="claude:search" content="A scorecard of how well a reading app supports each of its 21 languages: a coloured table with a row per language and a column per thing a reader meets, such as definitions, phrases, word forms and starter books. Below it, the weakest columns per language and the work each goes to, then details and methods.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Literata:opsz,wght@7..72,400;7..72,600&display=swap" rel="stylesheet">
<style>
/* VOICE: a measured report, plain and exact, like a newspaper's data page.
   IDEA: an examiner's mark sheet: every language graded on the same columns.
   PICTURE: the coloured table itself, carmine for weak, prussian for strong, hatched where not measured.
   COLOUR and TYPE: white and ink, carmine #c1121f and prussian #0b4f8a; Literata throughout.
   LAYOUT: finding as title, the table, the work it hands on, then a row per language and the methods. */
:root{color-scheme:light dark;--bg:light-dark(#fff,#0f1217);--ink:light-dark(#10131a,#e6e8ee);--soft:light-dark(#5a606b,#a3a9b5);--rule:light-dark(#e3e5ea,#262b35);
--t1:light-dark(#c1121f,#e0444f);--t2:light-dark(#f2b8bc,#6e2228);--t3:light-dark(#eef0f4,#2a2f3a);--t4:light-dark(#b9d3ec,#1d3e63);--t5:light-dark(#0b4f8a,#5a9fe0)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Literata,Georgia,serif;overflow-x:clip}
.band{padding:clamp(28px,4vw,56px) max(5vw,16px);max-width:1320px;margin:0 auto}
h1{font-size:clamp(30px,4.4vw,46px);line-height:1.08;font-weight:600;text-wrap:balance;margin:0 0 14px;max-width:24ch}
h2{font-size:24px;font-weight:600;margin:40px 0 10px}h3{font-size:17px;font-weight:600;margin:0 0 6px}
.lede{max-width:70ch;font-size:17px;margin:0 0 8px}.meta{color:var(--soft);font-size:14px;margin:0 0 24px}
.scroll{overflow-x:auto;border-top:2px solid var(--ink)}
table.grid{border-collapse:separate;border-spacing:3px;font-size:13.5px;min-width:1080px;width:100%}
.grid th{text-align:left;font-weight:600;vertical-align:bottom;padding:8px 6px;font-size:13px;line-height:1.25}
.grid tbody th{white-space:nowrap;font-size:14px}.grid a{color:inherit;text-decoration:none;border-bottom:1px solid var(--rule)}
.code{color:var(--soft);font-weight:400;font-size:12px}
.grid td{padding:7px 8px;border-radius:4px;white-space:nowrap;font-variant-numeric:tabular-nums;max-width:150px;overflow:hidden;text-overflow:ellipsis}
.t1{background:var(--t1);color:#fff}.t2{background:var(--t2)}.t3{background:var(--t3)}.t4{background:var(--t4)}.t5{background:var(--t5);color:#fff}
.none{background:repeating-linear-gradient(135deg,var(--t3) 0 4px,transparent 4px 8px);color:var(--soft)}
td.weak{outline:2px solid var(--ink);outline-offset:-2px;font-weight:600}
.key{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--soft);margin:12px 0 0;align-items:center}
.key span{display:inline-flex;align-items:center;gap:6px}.key i{display:inline-block;width:22px;height:14px;border-radius:3px}
.stories{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:18px 32px}
.story p{margin:0 0 6px;font-size:15px}
.find{max-width:75ch;padding-left:1.1em}.find li{margin:0 0 8px}
details{border-top:1px solid var(--rule);padding:4px 0}details:last-of-type{border-bottom:1px solid var(--rule)}
summary{cursor:pointer;padding:10px 0;display:flex;gap:14px;flex-wrap:wrap;align-items:baseline;min-height:44px}
summary span:first-child{font-weight:600;font-size:17px}.weakline{color:var(--soft);font-size:14px}
summary:focus-visible{outline:2px solid var(--t5);outline-offset:2px}
table.stack{border-collapse:collapse;width:100%;font-size:14.5px;margin:4px 0 14px}
.stack th{text-align:left;font-size:13px;color:var(--soft);font-weight:400;padding:4px 8px 4px 0;border-bottom:1px solid var(--rule)}
.stack td{padding:7px 8px 7px 0;border-bottom:1px solid var(--rule);vertical-align:top}.stack td:first-child{white-space:nowrap;font-weight:600}
.chip{display:inline-block;padding:2px 8px;border-radius:4px;white-space:nowrap}
dl{max-width:80ch}dt{font-weight:600;margin-top:10px}dd{margin:2px 0 0}
code{font-size:13px;overflow-wrap:anywhere}
@media(max-width:600px){table.stack{font-size:13px}.stack thead{display:none}.stack tr{display:grid;padding-block:10px;border-bottom:1px solid var(--rule)}.stack td{display:flow-root;border:0;padding:3px 0;padding-inline-start:6.5em;text-align:start}.stack td::before{content:attr(data-l);float:inline-start;width:6em;margin-inline-start:-6.5em;color:var(--soft);font-weight:400;white-space:normal}.stack td:first-child{display:none}}
</style><script>new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})</script></head>
<body><main>
<section class="band">
<h1>Phrases are the weakest part of almost every language; definitions are found but mostly not yet judged</h1>
<p class="lede">Each of HiLight's 21 languages, measured on the same columns: the first page of its starter book as the app shows it (230 different words and about 20 phrases), the whole starter book for forms and families, and the files the app ships. Open a language further down for the notes behind each number. Outlined cells are the language's three weakest columns.</p>
<p class="meta">Measured ${esc(card.built)} on the app's main branch, from the cloud. Run again in week 6 with the commands at the end.</p>
<div class="scroll">${table}</div>
<div class="key"><span><i class="t1"></i>under 50%</span><span><i class="t2"></i>50 to 69%</span><span><i class="t3"></i>70 to 84%</span><span><i class="t4"></i>85 to 94%</span><span><i class="t5"></i>95% or more, or works</span><span><i class="none"></i>not measured or not needed</span></div>
</section>
<section class="band">
<h2>What the table shows</h2>
<ol class="find">
<li><b>Phrases.</b> Of the phrases a reader would pick on a first page, between none (Japanese, Korean) and under half (Spanish, 46%) have their own dictionary entry. Every other phrase depends on the translation on the device, which is now hosted for all 20 languages but can't be checked from the cloud.</li>
<li><b>Definitions.</b> A definition is found for 90 to 100% of first-page words in every language. Whether it is the right one has only been judged for French, Russian and Chinese (82 to 88%), and those reviews came before several fixes.</li>
<li><b>Starter books.</b> Thai has none. Finnish's is in old spelling (7 of 230 first-page words), Japanese's is a short literary classic from 1915, and Dutch's has only 10 easy stories.</li>
<li><b>Forms, families and history.</b> Practice's Choose step reaches only 15% of Turkish cards, Arabic has no form table, Hindi words open a family only 36% of the time, Vietnamese and Thai have no families, and Chinese words have a history only 48% of the time.</li>
<li><b>Splitting.</b> Few slips on first pages: Turkish keeps a name's ending after an apostrophe (4 words), Japanese 2, Dutch 1 hyphenated name, Vietnamese 1.</li>
</ol>
</section>
<section class="band">
<h2>Where each weak column goes</h2>
<div class="stories">${stories}</div>
</section>
<section class="band">
<h2>Each language</h2>
${details}
</section>
<section class="band">
<h2>How each column was measured</h2>
<dl>${method}</dl>
<p>Targets used to rank the weakest columns: ${esc(targets)}. Definitions (90%) and phrases (every phrase shows a translation or a definition) come from the six-week plan; the others are set for this scorecard.</p>
<p>Not measured from the cloud, and why: whether a definition fits needs the definitions the app picks from live Wiktionary, which refuses the cloud, so it is recorded on the Mac; how good the translations are needs the model files from GitHub Pages, which the cloud can't reach; Listen depends on the voices on the reader's device; Thai has no starter book, so no first page.</p>
<p>To run it again: <code>node tools/language-scorecard/run.mjs</code> (see tools/language-scorecard/README.md in the repository).</p>
</section>
</main></body></html>`;
writeFileSync(out, html);
console.log(`wrote ${out}`);
