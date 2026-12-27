/**
 * Every number the eye simulation uses, in one place, with where it comes from.
 *
 * kind:
 *   "measured": read off a published study.
 *   "assumed":  nobody has measured it in a way we can use, or we could not open the study. It may be wrong.
 *
 * low and high are how far the number could reasonably be off. `--doubt` moves every number between them and shows
 * whether the comparison still holds.
 */

/** read: an automatic summary of the full text ('summary'), or only quoted in another paper ('quoted'). */
export const SOURCES = {
  boccardo2023: { cite: 'Boccardo et al. 2023', link: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10096186/', read: 'summary' },
  slattery2019: { cite: 'Return sweeps in reading, 2019', link: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6863793/', read: 'summary' },
  becker1972: { cite: 'Becker 1972, quoted in the 2019 paper on return sweeps', link: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6863793/', read: 'quoted' },
  halverson2008: { cite: 'Halverson 2008', link: 'https://www.cs.uoregon.edu/Reports/PHD-200811-Halverson.pdf', read: 'summary' },
  wolfe1998: { cite: 'Wolfe 1998', link: 'https://www.cns.nyu.edu/~msl/courses/2223/Readings/WolfeMillionTrials.pdf', read: 'summary' },
  chanceaux2013: { cite: 'Chanceaux & Grainger 2013', link: 'https://doi.org/10.3389/fpsyg.2013.00119', read: 'summary' },
  cane2012: { cite: 'Cane, Cauchard & Weger 2012', link: 'https://www.interruptions.net/literature/Cane-QJExpPsychol12.pdf', read: 'summary' },
};

export const NUMBERS = {
  // Holding the phone
  distanceMm: { value: 334, low: 258, high: 410, kind: 'measured', unit: 'mm from eye to phone', source: ['boccardo2023'], why: '33.4 cm for people under 40, standard deviation 7.6 cm.' },

  // One move of the eyes
  moveMs: { value: 21, low: 15, high: 30, kind: 'assumed', unit: 'ms', why: 'The part of a move that is the same for every distance. A usual textbook value. We did not open its source.' },
  moveMsPerDegree: { value: 2.2, low: 2, high: 3, kind: 'assumed', unit: 'ms per degree', why: 'The part that grows with the distance. A usual textbook value. We did not open its source.' },
  longMoveMsPerDegree: { value: 10, low: 0, high: 25, kind: 'assumed', unit: 'ms per degree', why: 'What a long move costs beyond its own time. Ane asked for long moves to be punished. That people avoid moves that take effort is measured (Koevoet et al. 2025), but not how much distance adds.' },
  landingError: { value: 0.1, low: 0.06, high: 0.14, kind: 'measured', unit: 'share of the distance', source: ['becker1972'], why: 'Moves of the eyes stop about 10% short. The range is assumed.' },
  clearRadius: { value: 1, low: 0.7, high: 1.5, kind: 'measured', unit: 'degrees', source: ['halverson2008'], why: 'Text can be read within about 1° of where the eyes rest. The range is assumed.' },
  shortStopMs: { value: 130, low: 100, high: 180, kind: 'measured', unit: 'ms', source: ['slattery2019'], why: 'The stop before a second, correcting move. The range is assumed.' },

  // Things that look alike
  msPerLookalike: { value: 25, low: 10, high: 30, kind: 'measured', unit: 'ms for each thing', source: ['wolfe1998'], why: 'Searching among things that are hard to tell apart takes 20 to 30 ms for each. The average over a million tries of all kinds was 15 ms.' },
  confusionReach: { value: 0.5, low: 0.4, high: 0.6, kind: 'measured', unit: 'share of the distance', source: ['chanceaux2013'], why: 'Things nearer to the target than half of its distance from the eyes make it hard to make out. So a longer move meets more of them.' },
  likenessPower: { value: 2, low: 1, high: 3, kind: 'assumed', unit: 'power', why: 'That likeness slows a search is well known. The shape of the curve is assumed: something that shares half of the look counts for a quarter.' },
  crossedShare: { value: 0.5, low: 0, high: 1, kind: 'assumed', unit: 'share of a lookalike beside the target', why: 'What a lookalike costs when the eyes only pass over it. Ane asked for this. We found no study that measures it.' },
  unknownLikeness: { value: 0.5, low: 0.3, high: 0.7, kind: 'assumed', unit: 'share', why: 'For a place with no words on it, such as an empty button.' },

  // How much each part of the look counts for likeness. The surface counts double.
  surfaceWeight: { value: 2, low: 1, high: 4, kind: 'assumed', unit: 'against 1 for size, weight, typeface, ink, mark and background', why: 'How much it helps that something lies on a surface of its own. That we group things by a shared area is well known, but not how much it counts beside the rest.' },
  lineOnlyBreak: { value: 0.5, low: 0.2, high: 0.8, kind: 'assumed', unit: 'share of a full break', why: 'A break made by a line, a shadow or white space alone, without another colour.' },

  // Going back to the text
  lostMs: { value: 1000, low: 400, high: 2500, kind: 'assumed', unit: 'ms', why: 'Finding the place again after landing on the wrong line. After a whole minute away readers needed 3.5 to 4.7 s (Cane et al. 2012). A look at a definition is much shorter.' },
  markedPlaceShare: { value: 0.53, low: 0.4, high: 0.8, kind: 'measured', unit: 'share of the time', source: ['cane2012'], why: 'A highlight on the place cut the extra reading from 4.7 to 2.5 s, when what is read anyway (1.2 s, from their other experiment) is taken away. The range is assumed.' },
  movedTextShare: { value: 0.3, low: 0, high: 1, kind: 'assumed', unit: 'share of losing the place', why: 'When the text moves for every word: the page is moved to bring the word to one height, or the lines part to make room.' },

  // The reader
  looksAtButtons: { value: 0.5, low: 0.2, high: 1, kind: 'assumed', unit: 'share of the words', why: 'How often someone who knows the buttons still looks at them before pressing.' },
};

/** The plain values, by name. `changed` replaces some of them. */
export function valuesOf(changed = {}) {
  for (const name of Object.keys(changed)) if (!(name in NUMBERS)) throw new Error(`No such number: ${name}`);
  return { ...Object.fromEntries(Object.entries(NUMBERS).map(([name, n]) => [name, n.value])), ...changed };
}
