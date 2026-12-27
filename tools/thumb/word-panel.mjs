/**
 * The word panel as it was on 27 December 2026, on an iPhone 15 with a short word: what new designs are compared with.
 * It stands here twice, because Settings lets the reader choose whether a level goes on to the next word.
 */
const PANEL = {
  mirror: ['previous', 'next', 'ignore'],
  page: { width: 393, height: 659 },
  touches: [
    { move: 'listen', x: 106, y: 421, w: 36, h: 36 },
    { move: 'translate', x: 113, y: 465, w: 193, h: 36 },
    { move: 'learning', x: 197, y: 521, w: 119, h: 40 },
    { move: 'known', x: 316, y: 521, w: 119, h: 40 },
    { move: 'previous', x: 46, y: 573, w: 60, h: 44 },
    { move: 'next', x: 183, y: 573, w: 197, h: 44 },
    { move: 'ignore', x: 333, y: 573, w: 88, h: 44 },
    { move: 'close', x: 197, y: 633, w: 361, h: 44 },
  ],
};

const STEPS = { open: ['word'], skip: ['next'], wrongNext: ['next', 'previous'], sentence: ['translate'], listen: ['listen'], ignore: ['ignore'], close: ['close'] };

export const DESIGNS = [
  { id: 'today', name: 'Today, a level stays at the word', ...PANEL, steps: { ...STEPS, markAndGoOn: ['learning', 'next'], markKnownAndGoOn: ['known', 'next'], wrongLevel: ['learning'] } },
  { id: 'today-on', name: 'Today, a level goes on to the next word', ...PANEL, steps: { ...STEPS, markAndGoOn: ['learning'], markKnownAndGoOn: ['known'], wrongLevel: ['previous', 'learning'] } },
];
