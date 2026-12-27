/** The suggested sets of keys as a page: what each one gains for each reader, and which keys it is made of. */
import { escape, keyboardPicture, STYLE } from './report.mjs';
import { USUAL_READER } from './readers.mjs';

const SURE = 95;

/** The keys to point out for each set, by place, and what they do. */
const KEYS = {
  today: { ArrowLeft: 'Previous', ArrowRight: 'Next', KeyN: 'Next', KeyP: 'Previous', Digit1: 'Unknown', Digit2: 'Learning', Digit3: 'Known', KeyT: 'Translate', KeyL: 'Listen', KeyI: 'Ignore' },
  setting: { ArrowLeft: 'Previous', ArrowRight: 'Next', KeyN: 'Next', KeyP: 'Previous', Digit1: 'Unknown', Digit2: 'Learning, and the next word', Digit3: 'Known, and the next word', KeyT: 'Translate', KeyL: 'Listen', KeyI: 'Ignore' },
  easiest: { KeyD: 'Next', KeyX: 'Previous', KeyU: 'Learning, and the next word', KeyT: 'Known, and the next word', KeyR: 'Translate', KeyG: 'Listen', KeyQ: 'Ignore' },
};
KEYS['a-and-d'] = { ...KEYS.setting, KeyA: 'Previous, as ←', KeyD: 'Next, as →' };
const NEW = { today: [], setting: [], 'a-and-d': ['KeyA', 'KeyD'], easiest: Object.keys(KEYS.easiest) };

const SAYS = {
  today: 'You press a level, and then a key for the next word.',
  setting: 'No new keys. When you press 2 or 3, you also go to the next word. HiLight already has this in Settings, as “Go to the next word” under “After you pick a level”. It is off unless you turn it on.',
  'a-and-d': 'A does what ← does and D does what → does: previous and next word, and the two answers in Practice and Sort. They lie side by side like the arrows, and many know them from games. All of today’s keys go on working.',
  easiest: 'D is next, X is previous, U is Learning and T is Known (both go on to the next word), R translates, G listens and Q ignores. T would no longer translate, and no letter tells you what it does.',
};

function board({ id, name }) {
  const marks = new Map(Object.entries(KEYS[id]).map(([place, says]) => [place, { strength: NEW[id].includes(place) ? 1 : 0.45, says }]));
  return `<section><h3>${escape(name)}</h3><p class="soft">${escape(SAYS[id])}</p>${keyboardPicture(marks, USUAL_READER, `The keys of: ${name}`)}</section>`;
}

const gain = ({ strain, easier, from }) => `<td class="${easier >= SURE ? 'easier' : from > 1 ? 'harder' : ''}">${strain}</td>`;
const table = (sets, rows) =>
  `<div class="scroll"><table><thead><tr><th>How the reader uses their hands</th>${sets.map((s) => `<th>${escape(s.name)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr><td>${escape(r.name)}</td>${r.cells.map(gain).join('')}</tr>`).join('')}</tbody></table></div>`;

export function betterKeysPage({ sets, rows, smallKeyboard }) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Easier keys for HiLight</title><meta name="claude:search" content="Three suggested sets of keyboard shortcuts for HiLight beside today's, with how much each one eases the strain on the hands for different ways of using them, and how certain that is."><style>${STYLE}</style></head><body>
<h1>Easier keys for HiLight</h1>
<p>The keyboard tool looked for the keys that tire the hands least in reading, Practice, Sort and Vocabulary. Nothing in the app has changed. These are suggestions to choose from.</p>
<p><strong>If you only use one hand, sets 1 and 2 are both easier than today’s keys, and set 2 gains the most of the two.</strong> With the other hand on the mouse, they are certain to be easier on a small keyboard, and probably easier on a laptop. If you use both hands on the keys, no set is certain to be easier. Moving all the keys, as in set 3, is not certain to gain more than set 2.</p>
<h2>What each set gains</h2>
<p>Today’s keys count as 100 in each row, and a lower number is easier. <span class="key easier">Blue</span> means that the set was easier in at least 95 of 100 tries, when the numbers behind the simulation were moved at random. The others are too uncertain to count on.</p>
<h3>On a laptop</h3>
${table(sets, rows)}
<h3 style="margin-top:28px">On a small keyboard without arrow keys</h3>
${table(sets, smallKeyboard)}
<h2>The sets</h2>
<p>New keys are dark blue. Point at a blue key to see what it does.</p>
<div class="boards">${sets.map(board).join('')}</div>
<h2>What the search had to respect</h2>
<p>The arrows, 1 2 3, Space, Enter and Esc stay as they are in every set. Every suggested key was looked for on US, German and French keyboards, where letters lie in different places. A and D were checked in all 26 layouts, and both are there with one press. No key needs Ctrl, Alt or ⌘, which belong to the browser and the system. No new key for the next or previous word lies beside one that ignores a word or gives it a level. A screen reader may keep single letters for itself while it reads a page, as it may with today’s letters.</p>
<p>A and D would do this while a word is open, and in Practice and Sort. When no word is open, A goes on opening the text settings, as it does today. K was left out because it marks a whole chapter as known when no word is open.</p>
<h2>What rests on a guess</h2>
<p>HiLight does not count which keys readers press, so how often each thing is done is assumed: 60% of the time reading, 20% in Practice, 10% in Sort and 10% in Vocabulary. Twelve of the numbers about hands are assumed too. How easy a key is to remember was weighed by judgement and not measured. E for next and D for previous came out slightly easier than A and D, but the difference is too small to matter, and A and D are easier to remember.</p>
</body></html>`;
}
