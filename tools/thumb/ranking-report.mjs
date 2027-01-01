/** The ranking of the app's pages (rank-pages.mjs) as one page to look at, in HiLight's own colours. */
import { HOW_OFTEN, PRESS_NAMES } from './app-pages.mjs';

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const nameOf = (move) => PRESS_NAMES[move] ?? move;
const PICTURES_SHOWN = 6;
const BESIDE = { easier: 'Easier', same: 'Cannot be told apart', harder: 'Harder' };

const STYLE = `
:root{color-scheme:light dark;--desk:light-dark(#f4ecde,#1b1815);--paper:light-dark(#fffdf6,#26221e);--ink:light-dark(#1d1b16,#f3ede2);--soft:light-dark(#655e50,#b5ab9a);--rule:light-dark(#dfd3bf,#423b33);--bar:light-dark(#b9a4e4,#8d74c4);--mark:light-dark(#ffdf85,#8a6410);--ring:#d0381b}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--desk);color:var(--ink);font:16px/1.55 Inter,system-ui,sans-serif;overflow-x:clip}
main{max-width:1180px;margin:auto;padding:32px 16px 56px}
h1,h2{font-family:Literata,Georgia,serif;line-height:1.1;text-wrap:balance}h1{font-size:clamp(32px,5vw,48px);margin:0 0 16px;max-width:20ch}h2{font-size:28px;margin:52px 0 10px}h3{font-size:16px;line-height:1.3;margin:0}
p,li{max-width:70ch}p{margin:0 0 12px}.soft{color:var(--soft);font-size:14px}mark{background:var(--mark);color:inherit;padding:0 3px;border-radius:3px}
.phones{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:20px 16px;margin:26px 0 12px;padding:0;list-style:none}
.phones li{display:flex;flex-direction:column;gap:6px}.screen{position:relative;border-radius:16px;overflow:hidden;border:1px solid var(--rule);max-width:230px}.screen img{display:block;width:100%}
.press{position:absolute;border:2.5px solid var(--ring);border-radius:8px;background:#d0381b1f}.press b{position:absolute;top:-10px;right:-2px;background:var(--ring);color:#fff;font-size:12px;line-height:1;padding:3px 5px;border-radius:6px}
.big{font:600 26px/1 Literata,Georgia,serif}
.sort{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.sort button{font:inherit;min-height:44px;padding:0 16px;border-radius:12px;border:2px solid transparent;background:var(--paper);color:inherit;cursor:pointer}.sort button[aria-pressed=true]{border-color:var(--ink);font-weight:600}
.wide{overflow-x:auto;background:var(--paper);border-radius:14px}table{border-collapse:collapse;width:100%;font-size:14px;line-height:1.4}
th,td{padding:10px 12px;text-align:left;vertical-align:top;border-bottom:1px solid var(--rule)}th{color:var(--soft);font-weight:600;vertical-align:bottom}tr:last-child td{border:0}.n{text-align:right;font-variant-numeric:tabular-nums}td.n{white-space:nowrap}
.page{min-width:210px}.page b{display:block}.press-name{min-width:130px}.bar{min-width:170px;font-variant-numeric:tabular-nums}.bar i{display:block;height:10px;border-radius:0 4px 4px 0;background:var(--bar);margin-top:4px}
tr.known{background:var(--mark)}
@media(max-width:600px){.phones{grid-template-columns:1fr 1fr}.page{min-width:170px}}`;

const USUAL_WORDS = {
  title: 'Thumb strain in HiLight, page by page',
  answer: '<p>What a reader usually does on each page and card, ranked by how much it strains the thumb.</p>',
  limits: '<h2>How to read this</h2><p>The numbers compare pages. They do not say how much a thumb hurts, and how often readers do each task is a guess. The guide, docs/thumb-simulation.md, says how far they can be trusted.</p>',
};

/** The pages that add up to most strain in a day: the ones shown as pictures. */
export const mostInADay = (rows) => [...rows].sort((a, b) => b.strainInADay - a.strainInADay).slice(0, PICTURES_SHOWN);

/** The presses of a task, the hardest first. */
const pressesOf = (row) => [...row.moves].sort((a, b) => b.each - a.each);

/** The page's own picture, with what is pressed on it and the strain of each press. */
function phone(row, { design, session }, picture) {
  const { width, height } = design.page;
  const share = (part, whole) => `${((part / whole) * 100).toFixed(1)}%`;
  const shown = design.touches.filter((t) => t.picture === row.page.picture);
  const marks = shown.map((t) => {
    const cost = row.moves.find((m) => m.move === t.move).each;
    const right = t.to ? t.to.x : t.x;
    return `<span class="press" style="left:${share(t.x - t.w / 2, width)};top:${share(t.y - t.h / 2, height)};width:${share(right - t.x + t.w, width)};height:${share(t.h, height)}"><b>${cost.toFixed(1)}</b></span>`;
  });
  const list = pressesOf(row).map((m) => `${escape(nameOf(m.move))} ${m.each.toFixed(1)}`);
  return `<li><div class="screen"><img alt="${escape(row.page.name)}" src="${picture}">${marks.join('')}</div><h3>${escape(row.page.name)}</h3><span class="soft">${escape(row.page.task)}</span><span><b class="big">${row.strain.toFixed(1)}</b> each time, ${HOW_OFTEN[row.page.often].name.toLowerCase()}</span><span class="soft">${list.join(', ')}${session.words > 1 ? ' (averages)' : ''}</span></li>`;
}

function tableRow(row, most) {
  const hardest = pressesOf(row)[0];
  const { from, to } = row.places;
  return `<tr${row.page.id === 'word-panel' ? ' class="known"' : ''} data-strain="${row.strain}" data-press="${row.strain / row.presses}" data-day="${row.strainInADay}"><td class="n">${row.place}</td><td class="page"><b>${escape(row.page.name)}</b>${escape(row.page.task)}</td><td class="bar">${row.strain.toFixed(1)}<i style="width:${((row.strain / most) * 100).toFixed(1)}%"></i></td><td class="n">${Math.round(row.presses)}</td><td class="n">${(row.strain / row.presses).toFixed(1)}</td><td class="press-name">${escape(nameOf(hardest.move))}, ${hardest.each.toFixed(1)}</td><td>${HOW_OFTEN[row.page.often].name}</td><td class="n">${row.strainInADay < 0.95 ? 'under 1' : Math.round(row.strainInADay)}</td><td class="n">${from === to ? from : `${from} to ${to}`}</td><td>${row.page.id === 'word-panel' ? '' : BESIDE[row.besideWordPanel]}</td></tr>`;
}

const SORTER = `{const body=document.querySelector('tbody'),buttons=[...document.querySelectorAll('.sort button')];
for(const b of buttons)b.onclick=()=>{const k=b.dataset.by,down=k==='day'?-1:1;for(const o of buttons)o.setAttribute('aria-pressed',o===b);body.append(...[...body.rows].sort((x,y)=>down*(x.dataset[k]-y.dataset[k])))}}`;

/**
 * `rows` from rankPages, `tasks` by page id from taskOf, `pictures` by picture name as image addresses (those of
 * `mostInADay`). `words` are the parts a person can write after looking at the numbers: { title, answer, limits }, as HTML.
 */
export function rankingPage(rows, tasks, pictures, words = USUAL_WORDS) {
  const most = Math.max(...rows.map((r) => r.strain));
  const worst = mostInADay(rows);
  const heads = ['Place', 'Page or card, and the usual task', 'Strain of the task', 'Presses', 'Strain of one press', 'Hardest press', 'How often', 'Strain in a day', 'Place can lie between', 'Beside the word panel'];
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Thumb strain in HiLight, page by page</title><meta name="claude:search" content="A ranking of every page and card in the HiLight reading app by how much a usual task there strains the thumb on a phone. Pictures of the app with the pressed buttons outlined, and a table that can be sorted by strain, by press and by strain in a day."><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Literata:wght@600&display=swap"><style>${STYLE}</style></head><body><main>
<h1>${words.title}</h1>${words.answer}
<h2>The six that add up to most in a day</h2><p>The outlined buttons are what the reader presses, with the strain of each press. 1 is a press on a large button in the easiest place.</p>
<ul class="phones">${worst.map((r) => phone(r, tasks.get(r.page.id), pictures.get(r.page.picture))).join('')}</ul>
<h2>All ${rows.length} pages and cards</h2><p>The easiest task comes first. The word panel is marked, so that you can compare the others with it.</p>
<div class="sort"><button data-by="strain" aria-pressed="true">By strain of the task</button><button data-by="press" aria-pressed="false">By strain of one press</button><button data-by="day" aria-pressed="false">By strain in a day</button></div>
<div class="wide"><table><thead><tr>${heads.map((h, i) => `<th${[0, 3, 4, 7, 8].includes(i) ? ' class="n"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => tableRow(r, most)).join('')}</tbody></table></div>
${words.limits}</main><script>${SORTER}</script></body></html>`;
}
