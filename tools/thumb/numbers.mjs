/**
 * Every number the thumb simulation uses, in one place, with where it comes from.
 *
 * kind:
 *   "measured": read off a published study.
 *   "fitted":   worked out so that the simulation gives a published result back (tools/thumb/fit.mjs does it).
 *   "assumed":  nobody has measured it in a way we can use. It is a judgement, and may be wrong.
 *
 * low and high are how far the number could reasonably be off. `--what-if` moves every number between them and shows
 * whether the comparison still holds.
 */

/** read: the whole paper ('full'), an automatic summary of its full text ('summary'), or its abstract only ('abstract'). */
export const SOURCES = {
  coppola2018: { cite: 'Coppola et al. 2018', doi: '10.1016/j.apergo.2017.12.015', read: 'full' },
  freyLaw2010: { cite: 'Frey Law & Avin 2010', doi: '10.1080/00140130903389068', read: 'full' },
  freyLaw2012: { cite: 'Frey-Law et al. 2012', doi: '10.1016/j.jbiomech.2012.04.018', read: 'full' },
  looft2018: { cite: 'Looft et al. 2018', doi: '10.1016/j.jbiomech.2018.06.005', read: 'full' },
  xiong2016: { cite: 'Xiong & Muraki 2016', doi: '10.1186/s40064-016-2877-y', read: 'full' },
  trudeau2014: { cite: 'Trudeau et al. 2014', doi: '10.1371/journal.pone.0107070', read: 'full' },
  trudeau2012: { cite: 'Trudeau et al. 2012', doi: '10.1016/j.jbiomech.2012.07.012', read: 'abstract' },
  le2018: { cite: 'Le et al. 2018', doi: '10.1145/3173574.3173605', read: 'summary' },
  lee2024: { cite: 'Lee et al. 2024', doi: '10.1080/10447318.2024.2327199', read: 'summary' },
  chang2017: { cite: 'Chang et al. 2017', doi: '10.1016/j.apergo.2016.12.008', read: 'abstract' },
};

export const NUMBERS = {
  // The hand
  thumbPerHand: { value: 0.56, low: 0.53, high: 0.58, kind: 'measured', unit: 'thumb length ÷ hand length', source: ['xiong2016', 'coppola2018'], why: '101.6 ÷ 176 mm, 101.2 ÷ 180.3 mm and 100 ÷ 190 mm in three groups of people.' },
  baseOutsideMm: { value: 8, low: 3, high: 15, kind: 'assumed', unit: 'mm', why: 'How far the point the thumb turns about sits outside the side of the screen.' },
  gripLowMm: { value: 37, low: 30, high: 44, kind: 'measured', unit: 'mm above the bottom of the phone', source: ['lee2024'], why: 'The thumb joint sat 50 mm up on average, with a standard deviation of 13 mm. This is one deviation below.' },
  gripHighMm: { value: 63, low: 56, high: 76, kind: 'measured', unit: 'mm above the bottom of the phone', source: ['lee2024'], why: 'One standard deviation above the average.' },
  restAngle: { value: 49, low: 37, high: 61, kind: 'measured', unit: 'degrees up from straight across', source: ['lee2024'], why: 'The way the thumb points when it holds a phone: 131° on average, standard deviation 12°, counted from the other side.' },

  // Where it is easy to press
  easyNear: { value: 0.33, low: 0.25, high: 0.4, kind: 'assumed', unit: 'thumb lengths from the base', why: 'Nearer than this the thumb bends into the palm. It is the 34 mm of tools/thumb-model.mjs.' },
  easyFar: { value: 0.66, low: 0.55, high: 0.75, kind: 'assumed', unit: 'thumb lengths from the base', why: 'Further than this the thumb has to straighten. It is the 68 mm of tools/thumb-model.mjs.' },
  fullReach: { value: 0.85, low: 0.78, high: 1, kind: 'assumed', unit: 'thumb lengths from the base', why: 'Further than this the hand has to move on the phone.' },
  easySwing: { value: 45, low: 30, high: 60, kind: 'assumed', unit: 'degrees to each side of the way the thumb rests', why: 'How far the thumb swings without strain.' },
  fullSwing: { value: 95, low: 80, high: 110, kind: 'assumed', unit: 'degrees to each side', why: 'How far it can swing before the hand has to move.' },

  // How hard each thing is
  pressLoad: { value: 0.25, low: 0.15, high: 0.4, kind: 'assumed', unit: 'share of full strength', why: 'The short push of a press. It scales everything alike, so it hardly changes a comparison.' },
  pressSeconds: { value: 0.15, low: 0.1, high: 0.2, kind: 'assumed', unit: 's', why: 'How long that push lasts.' },
  awkwardFactor: { value: 2.5, low: 1.5, high: 3.3, kind: 'measured', unit: 'times an easy press', source: ['coppola2018', 'chang2017'], why: 'A far place against a near one: 1.4 to 1.6 times the muscle activity, 2.5 times the discomfort. Keys far from where the thumb rests against keys near it: 3.3 times the discomfort. That bending into the palm costs as much as stretching is assumed.' },
  swingPerMm: { value: 0.000765, low: 0.000504, high: 0.001147, kind: 'fitted', unit: 'share of full strength × s, per mm', source: ['xiong2016'], why: 'So that swinging from side to side tires the thumb after 75 s.' },
  bendPerMm: { value: 0.00081, low: 0.000581, high: 0.001143, kind: 'fitted', unit: 'share of full strength × s, per mm', source: ['xiong2016'], why: 'So that bending and stretching tires the thumb after 43 s.' },
  smallTargetFactor: { value: 1.786, low: 1.506, high: 2.179, kind: 'fitted', unit: 'times a press on a 9 mm button, for a 3 mm one', source: ['xiong2016'], why: 'So that pressing 3 mm buttons tires the thumb after 78 s, and 9 mm ones after 129 s.' },
  slideFactor: { value: 1.3, low: 1, high: 2, kind: 'assumed', unit: 'times the same movement in the air', why: 'The thumb drags on the glass and must stay on it.' },
  holdLoad: { value: 0.03, low: 0.01, high: 0.1, kind: 'assumed', unit: 'share of full strength', why: 'Keeping the thumb down on the glass, for a press and hold. Less than the 5 to 12% that was measured while the thumb moves (Coppola et al. 2018).' },
  hoverLoad: { value: 0.01, low: 0.005, high: 0.03, kind: 'assumed', unit: 'share of full strength', why: 'Keeping the thumb in the air between two presses that follow quickly.' },
  regripLoad: { value: 0.25, low: 0.15, high: 0.4, kind: 'assumed', unit: 'share of full strength', why: 'Moving the phone in the hand to reach further.' },
  regripSeconds: { value: 0.6, low: 0.3, high: 1, kind: 'assumed', unit: 's', why: 'How long that takes. It is done once on the way there and once back.' },

  // Time
  bitsPerSecond: { value: 12, low: 10, high: 14, kind: 'measured', unit: 'bits per second', source: ['trudeau2014'], why: 'How fast a thumb hits its mark, 11.1 to 13.2 depending on the direction.' },
  settleSeconds: { value: 1, low: 0.5, high: 2, kind: 'assumed', unit: 's', why: 'After this long with nothing to press, the thumb rests.' },
  lookSeconds: { value: 1.5, low: 0.8, high: 3, kind: 'assumed', unit: 's', why: 'Reading the definition before choosing.' },
  chooseSeconds: { value: 0.5, low: 0.3, high: 1, kind: 'assumed', unit: 's', why: 'Between two presses of one job.' },

  // How strain builds up and goes away
  tireRate: { value: 0.0098, low: 0.0075, high: 0.0125, kind: 'measured', unit: 'per second', source: ['freyLaw2012'], why: 'F for the muscles of the hand. The range is assumed.' },
  recoverRate: { value: 0.00064, low: 0.0005, high: 0.0008, kind: 'measured', unit: 'per second', source: ['freyLaw2012'], why: 'R for the muscles of the hand, while they work. The range is assumed.' },
  restRecovery: { value: 30, low: 14, high: 69, kind: 'measured', unit: 'times faster at rest', source: ['looft2018'], why: 'r for the muscles of the hand.' },
};

/** The plain values, by name. `changed` replaces some of them. */
export function valuesOf(changed = {}) {
  for (const name of Object.keys(changed)) if (!(name in NUMBERS)) throw new Error(`No such number: ${name}`);
  return { ...Object.fromEntries(Object.entries(NUMBERS).map(([name, n]) => [name, n.value])), ...changed };
}
