/** The comparison as a page: which design is easier for which reader, the keys on a drawn keyboard, and what each layout lacks. */
import { pressesByLayout } from './compare.mjs';
import { KEYBOARDS } from './keyboards.mjs';
import { WAYS } from './readers.mjs';
import { LAYOUTS, strokesFor } from './strokes.mjs';

export const escape = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export const STYLE = `
:root{color-scheme:light dark;--page:light-dark(#fff,#0f1318);--key:light-dark(#fff,#1c232b);--case:light-dark(#dfe5ea,#29323c);--ink:light-dark(#16202a,#edf1f4);--soft:light-dark(#53616e,#a5b1bc);--rule:light-dark(#d5dce2,#333d48);--main:light-dark(#1757ac,#84b9f3);--easy:light-dark(#d3e6fb,#143a63);--hard:light-dark(#ffdccb,#66301a)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}body{margin:0 auto;padding:28px 16px 56px;max-width:1080px;background:var(--page);color:var(--ink);font:16px/1.55 system-ui,sans-serif}
h1{font-size:34px;line-height:1.1;margin:0 0 14px;max-width:22ch}h2{font-size:22px;line-height:1.25;margin:44px 0 8px}h3{font-size:16px;margin:0 0 6px}p{max-width:68ch;margin:0 0 12px}.soft{color:var(--soft);font-size:14px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:15px}th,td{padding:9px 10px;text-align:right;border-bottom:1px solid var(--rule);font-variant-numeric:tabular-nums}th{font-weight:600;color:var(--soft);font-size:14px;vertical-align:bottom}th:first-child,td:first-child{text-align:left}
.easier{background:var(--easy);font-weight:600}.harder{background:var(--hard);font-weight:600}.key{display:inline-block;padding:0 7px;border-radius:4px}
.boards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:28px 24px;margin-top:18px}svg{display:block;width:100%;height:auto}
.case{fill:var(--case)}.cap{fill:var(--key)}.used{fill:var(--main)}.board text{font:600 8px system-ui,sans-serif;text-anchor:middle;fill:var(--soft)}.board .on{fill:var(--page)}
@media(max-width:600px){h1{font-size:28px}table{font-size:13px}th,td{padding:7px 6px}}`;

const CAP_NAMES = { Escape: 'esc', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'shift', ShiftRight: 'shift', Space: '', Backspace: '', Enter: 'enter', Tab: 'tab', Fn: 'fn', MetaLeft: '⌘', MetaRight: '⌘' };

/** In key widths. The others are 0.9 wide, with a gap round them. */
const CAP_WIDTHS = { Space: 5, ShiftLeft: 1.2, ShiftRight: 1.5, Enter: 1.2 };

/** The keys a design's jobs press for this reader, with how much of the whole effort each has. */
function shareOfKeys(design, result, reader) {
  const keyboard = KEYBOARDS[reader.keyboard];
  const all = result.moves.reduce((sum, m) => sum + m.effort, 0);
  const share = new Map();
  for (const { move, effort } of result.moves) {
    const press = design.presses.find((p) => p.move === move);
    const { held, pressed } = strokesFor(press, { keyboard, layout: reader.layout, claimed: design.claimed }).strokes[0];
    for (const key of [held, pressed].filter(Boolean)) share.set(key, (share.get(key) ?? 0) + effort / all);
  }
  return share;
}

/** The keyboard from above. `marked` says which keys are filled: by place, how strongly (0 to 1) and what to say about it. */
export function keyboardPicture(marked, reader, label) {
  const { places, keyMm } = KEYBOARDS[reader.keyboard];
  const all = [...places.values()];
  const [left, right] = [Math.min(...all.map((p) => p.x)) - keyMm, Math.max(...all.map((p) => p.x)) + keyMm];
  const [top, foot] = [Math.min(...all.map((p) => p.y)) - keyMm, Math.max(...all.map((p) => p.y)) + keyMm];
  const heights = (key) => (/^Arrow(Up|Down)$/.test(key) && places.get('ArrowDown').y - places.get('ArrowUp').y < keyMm ? 0.44 : 0.9);
  const caps = [...places].map(([key, { x, y }]) => {
    const [w, h] = [(CAP_WIDTHS[key] ?? 0.9) * keyMm, heights(key) * keyMm];
    const name = CAP_NAMES[key] ?? (LAYOUTS[reader.layout].keys[key]?.[0] ?? '').toUpperCase();
    const mark = marked.get(key);
    const box = `x="${(x - w / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5"`;
    const fill = mark ? `<rect class="used" ${box} opacity="${mark.strength.toFixed(2)}"><title>${escape(mark.says)}</title></rect>` : '';
    return `<rect class="cap" ${box}/>${fill}<text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}"${mark ? ' class="on"' : ''}>${escape(name)}</text>`;
  });
  return `<svg class="board" viewBox="${left} ${top} ${right - left} ${foot - top}" role="img" aria-label="${escape(label)}"><rect class="case" x="${left}" y="${top}" width="${right - left}" height="${foot - top}" rx="8"/>${caps.join('')}</svg>`;
}

function readersTable(title, designs, rows) {
  const cell = (c) => `<td class="${c.sure ?? ''}">${c.strain}${c.complete ? '' : '*'}</td>`;
  return `<div class="scroll"><table><thead><tr><th>${title}</th>${designs.map((d) => `<th>${escape(d.name)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr><td>${escape(r.name)}</td>${r.cells.map(cell).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/** The layouts in which a press of the design has no key, or the key with its sign does something else. */
function layoutsTable(design, keyboard) {
  const rows = pressesByLayout(design, keyboard)
    .map(({ name, presses }) => ({ name, missing: presses.filter((p) => p.keys === 0 && !p.taken).map((p) => p.move), other: presses.filter((p) => p.taken).map((p) => p.move) }))
    .filter((r) => r.missing.length || r.other.length);
  if (!rows.length) return '<p>Every key works in every layout.</p>';
  return `<div class="scroll"><table><thead><tr><th>Layout</th><th style="text-align:left">No key does this</th><th style="text-align:left">The key with this sign does something else</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${escape(r.name)}</td><td style="text-align:left">${escape(r.missing.join(', '))}</td><td style="text-align:left">${escape(r.other.join(', '))}</td></tr>`).join('')}</tbody></table></div>`;
}

/** The darker a key, the more of the work it is. */
const marksOfWork = (design, result, reader) =>
  new Map([...shareOfKeys(design, result, reader)].map(([key, part]) => [key, { strength: Math.min(1, 0.45 + 2 * part), says: `${Math.round(part * 100)}% of the work` }]));

const board = (design, result, reader) =>
  `<section><h3>${escape(design.name)}</h3><p class="soft">${result.keysPerWord.toFixed(1)} keys and ${result.handMovesPerWord.toFixed(1)} hand moves for each word</p>${keyboardPicture(marksOfWork(design, result, reader), reader, 'The keys used, on a keyboard')}</section>`;

export function reportPage({ designs, results, readers, reader }) {
  const [first] = designs;
  const setting = `${KEYBOARDS[reader.keyboard].name.toLowerCase()} keyboard, ${LAYOUTS[reader.layout].name} layout, ${reader.hand} hand size`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Keyboard strain compared</title><meta name="claude:search" content="A comparison of ways to work with keyboard keys by how much they strain the fingers and arms. Tables show which way is easier for different readers and keyboards, drawn keyboards show the keys each way uses, and a last table lists country layouts in which a key is missing."><style>${STYLE}</style></head><body>
<h1>How much each way of using the keys strains the hands</h1>
<p>A simulated reader goes through the same fifty words with each way of using the keys. The strain is how tired the most tired finger or arm gets. In each row, “${escape(first.name)}” counts as 100 for that reader, and a lower number is easier.</p>
<p><span class="key easier">Blue</span> is easier and <span class="key harder">orange</span> is harder in at least 95 of 100 tries, when every number behind the simulation is moved at random as far as it could reasonably be off. The others are too close or too uncertain to tell apart.</p>
<h2>For different readers</h2>
<p class="soft">On a ${escape(setting)}.</p>
${readersTable('How the reader uses their hands', designs, readers.ways)}
<h2>On different keyboards</h2>
<p class="soft">${escape(WAYS[reader.way].name)}, ${escape(LAYOUTS[reader.layout].name)} layout.</p>
${readersTable('Keyboard', designs, readers.keyboards)}
<h2>The keys that each way uses</h2>
<p>The stronger the blue, the more of the work is done on that key.</p>
<div class="boards">${designs.map((d) => board(d, results.find((r) => r.id === d.id), reader)).join('')}</div>
<h2>Layouts in which a key does not work</h2>
<p>${Object.keys(LAYOUTS).length} layouts were tried. The ones that are not listed have a key for everything.</p>
${layoutsTable(first, reader.keyboard)}
<h2>What the numbers cannot tell</h2>
<p>They compare ways of working. They do not say whether a real hand will hurt. Many of the numbers behind them are assumed, among them how weak the little finger is and what it costs to hold Shift. No experiment was found that could check the result against real tired fingers.</p>
</body></html>`;
}
