/** The comparison as a page: a table with bars, and for every design a phone with its touches and the strain over time. */
import { PHONES } from './phones.mjs';
import { JOBS } from './session.mjs';
import { effortMap, touchesOnPhone, USUAL_READER } from './simulate.mjs';

const CELL_MM = 4;
/** Where each shade of the map begins, in easy presses. The last one is out of reach without moving the phone in the hand. */
const SHADES = [0, 1.5, 2, 3, 4, 5.5];
const SHADE_NAMES = ['easiest', '1.5 presses', '2', '3', '4', 'the phone must be moved in the hand'];

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const shadeOf = (effort) => SHADES.findLastIndex((from) => effort >= from);

const STYLE = `
:root{color-scheme:light dark;--page:light-dark(#f9f9f9,#0b0b0b);--card:light-dark(#fff,#191919);--ink:light-dark(#191919,#efefef);--soft:light-dark(#666,#9c9c9c);--rule:light-dark(#ddd,#383838);--main:light-dark(#257de0,#338ced);--other:light-dark(#8a8a8a,#8a8a8a);--s0:light-dark(#eef5fe,#14202e);--s1:light-dark(#cce3fd,#12304f);--s2:light-dark(#9dc8f7,#0f4a96);--s3:light-dark(#6aabf1,#1b64be);--s4:light-dark(#338ced,#338ced);--s5:light-dark(#1757ac,#84b9f3);--touch:light-dark(#191919,#efefef);--touchfill:light-dark(#ffffffd9,#191919d9)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
body{margin:0 auto;padding:24px 16px 48px;max-width:1120px;background:var(--page);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
h1{font-size:26px;line-height:1.25;margin:0 0 8px}h2{font-size:20px;margin:36px 0 8px}h3{font-size:16px;line-height:1.3;margin:0 0 2px}
p{max-width:70ch;margin:0 0 10px}.soft{color:var(--soft);font-size:14px}
.wide{overflow-x:auto}table{border-collapse:collapse;background:var(--card);width:100%;font-size:14px}
th,td{padding:7px 10px;text-align:right;border-bottom:1px solid var(--rule);white-space:nowrap;font-variant-numeric:tabular-nums}
th{font-weight:600;color:var(--soft);vertical-align:bottom;white-space:normal}th:first-child,td:first-child{text-align:left;white-space:normal;min-width:200px}
.bar{width:220px;min-width:180px;text-align:left}.bar i{display:inline-block;height:14px;border-radius:0 4px 4px 0;background:var(--main);vertical-align:-2px;margin-right:6px}.ref i{background:var(--other)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:16px}.card{background:var(--card);border-radius:10px;padding:14px}
.both{display:flex;gap:12px;margin-top:10px;align-items:flex-start}svg{display:block;flex:none}svg text{font:11px system-ui,sans-serif;fill:var(--soft)}.phone text{font-size:4px;fill:var(--touch)}
${SHADES.map((_, i) => `.s${i}{fill:var(--s${i});background:var(--s${i})}`).join('')}
.touch{fill:var(--touchfill);stroke:var(--touch);stroke-width:.5}.slide{stroke:var(--touch);stroke-width:.9;fill:none}
.legend{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:14px;margin:0 0 14px}.legend b{display:inline-block;width:14px;height:14px;border-radius:3px;margin-right:5px;vertical-align:-2px}
ol{margin:0;padding-left:20px;font-size:13px;line-height:1.45}`;

/** The phone from the front, shaded by how hard a press is at each place, with the used touches numbered. */
function phonePicture(design, result) {
  const { width, height } = PHONES[USUAL_READER.phone].bodyMm;
  const cells = effortMap(USUAL_READER, result.gripMm, CELL_MM).map(
    (c) => `<rect class="s${shadeOf(c.effort)}" x="${c.x - CELL_MM / 2}" y="${(height - c.up - CELL_MM / 2).toFixed(1)}" width="${CELL_MM + 0.1}" height="${CELL_MM + 0.1}"><title>${c.effort.toFixed(1)} easy presses</title></rect>`,
  );
  const places = touchesOnPhone(design, USUAL_READER);
  const touches = result.moves.map(({ move }, i) => {
    const { at, path, size } = places.get(move);
    const y = (up) => height - up;
    const line = path.length ? `<path class="slide" d="M${[at, ...path].map((p) => `${p.x.toFixed(1)} ${y(p.up).toFixed(1)}`).join('L')}"/><circle class="touch" r="1.4" cx="${path.at(-1).x}" cy="${y(path.at(-1).up)}"/>` : '';
    const box = path.length ? '' : `<rect class="touch" rx="1.5" x="${at.x - size.w / 2}" y="${y(at.up) - size.h / 2}" width="${size.w}" height="${size.h}"/>`;
    return `<g>${box}${line}<title>${escape(move)}</title><text x="${at.x}" y="${y(at.up) + 1.4}" text-anchor="middle">${i + 1}</text></g>`;
  });
  return `<svg class="phone" width="150" viewBox="0 0 ${width} ${height}" role="img" aria-label="Where the touches are"><clipPath id="body"><rect width="${width}" height="${height}" rx="9"/></clipPath><g clip-path="url(#body)">${cells.join('')}${touches.reverse().join('')}</g></svg>`;
}

/** The strain from the first word to the fiftieth, beside that of the design everything is compared with. */
function strainOverTime(result, reference, top) {
  const [W, H, FOOT] = [150, 110, 16];
  const end = Math.max(result.line.at(-1).at, reference.line.at(-1).at);
  const path = (line) => `M${line.map((p) => `${((p.at / end) * W).toFixed(1)} ${(H - (p.strain / top) * H).toFixed(1)}`).join('L')}`;
  const own = result === reference ? '' : `<path d="${path(result.line)}" fill="none" stroke="var(--main)" stroke-width="2"/>`;
  return `<svg width="${W}" height="${H + FOOT}" role="img" aria-label="Strain over fifty words: ${result.strain}, against 100"><path d="M0 ${H}H${W}" stroke="var(--rule)"/><path d="${path(reference.line)}" fill="none" stroke="var(--other)" stroke-width="2"/>${own}<text x="0" y="${H + 13}">first word</text><text x="${W}" y="${H + 13}" text-anchor="end">fiftieth</text></svg>`;
}

function card(design, result, reference, top) {
  const touches = result.moves.map((m) => `<li>${escape(m.move)}: ${m.times} times, ${m.each.toFixed(1)} each</li>`);
  const missing = result.notDrawn.length ? `<p class="soft">Judged too kindly: it does not say how to ${result.notDrawn.map((j) => JOBS[j].toLowerCase()).join(', ')}.</p>` : '';
  return `<section class="card"><h3>${escape(design.id)}. ${escape(design.name)}</h3><p class="soft">Strain ${result.strain}</p>${missing}<div class="both">${phonePicture(design, result)}<div>${strainOverTime(result, reference, top)}<ol>${touches.join('')}</ol></div></div></section>`;
}

function table(results, reference) {
  const most = Math.max(...results.map((r) => r.strain));
  const doubted = results.some((r) => r.doubt);
  const head = ['Design', 'Strain, right hand', ...results[0].readers.map((r) => r.name), 'Hardest reader', 'Touches a word', ...(doubted ? ['Nine tries in ten lie between', 'Easier than the grey one in'] : [])];
  const rows = results.map((r) => {
    const doubt = !doubted ? [] : [`${Math.round(r.doubt.from * 100)} and ${Math.round(r.doubt.to * 100)}`, r === reference ? '' : `${r.doubt.easier} of ${r.doubt.tries}`];
    const cells = [...r.readers.map((x) => x.strain), r.hardest.strain, r.touchesPerWord.toFixed(1), ...doubt];
    return `<tr${r === reference ? ' class="ref"' : ''}><td>${escape(r.id)}. ${escape(r.name)}</td><td class="bar"><i style="width:${(r.strain / most) * 75}%"></i>${r.strain}</td>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
  });
  return `<div class="wide"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

export function reportPage(designs, results) {
  const reference = results.find((r) => r.id === designs[0].id);
  const top = Math.max(...results.map((r) => r.line.at(-1).strain), 100) * 1.05;
  const legend = SHADES.map((_, i) => `<span><b class="s${i}"></b>${SHADE_NAMES[i]}</span>`).join('');
  return `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Thumb strain compared</title><meta name="claude:search" content="A comparison of phone designs by how much they strain the thumb. A table with bars ranks the designs, and for each one a phone is drawn with its touches, shaded by how hard each place is to press, beside a line of the strain over fifty words."><style>${STYLE}</style>
<h1>How much each design strains the thumb</h1>
<p>A simulated reader goes through fifty words with every design and does the same jobs in the same order. The strain is how tired the most tired muscle of the thumb gets on the way. “${escape(reference.name)}” counts as 100 for the right hand alone, on an iPhone 15 with HiLight opened from the Home Screen. A lower number is easier.</p>
<p>The numbers only compare designs. They do not say whether a real thumb will hurt, and small differences mean nothing.</p>
${results.some((r) => r.doubt) ? '<p>Many of the numbers behind the simulation are assumed. So the comparison was made again a hundred times, with every number moved at random as far as it could reasonably be off. The last two columns show what came out.</p>' : ''}
${table(results, reference)}
<h2>Where the thumb goes</h2>
<p>The shade shows how much it costs the right thumb to press at each place, counted in easy presses. The numbered places are the ones the design uses, and number 1 costs the most over the fifty words. The blue line is the strain from the first word to the fiftieth, and the grey line is “${escape(reference.name)}”.</p>
<div class="legend">${legend}</div>
<div class="cards">${results.map((r) => card(designs.find((d) => d.id === r.id), r, reference, top)).join('\n')}</div></html>`;
}
