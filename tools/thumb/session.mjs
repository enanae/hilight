/**
 * What a reader does with a design: everyday jobs, made of touches, put together into a reading session that is the
 * same for every design.
 *
 * A design is written down like this (the shape of the sketches in the word panel rounds):
 *
 *   {
 *     id, name,
 *     page: { width: 390, height: 660 },        the page it is drawn on, in CSS px
 *     mirror: true,                             if it turns round for the left hand; a list of moves if only those do
 *     touches: [                                x and y are the centre of what is pressed
 *       { move: 'level', x, y, w, h },
 *       { move: 'next', x, y, w, h, to: { x, y } },          a slide
 *       { move: 'pull', x, y, w, h, via: [{ x, y }], to },   a slide that bends
 *       { move: 'peek', x, y, w, h, holdMs: 500 },           a press and hold
 *     ],
 *     steps: {                                  which touches each job takes, in order
 *       markAndGoOn: ['level', 'next'], markKnownAndGoOn: ['level', 'level', 'next'], skip: ['next'], ...
 *     },
 *   }
 *
 * Every move has a name of its own. A movement that does two things is named once: ['level next']. A job that takes no
 * touch is []. When a job goes different ways from time to time, give a list of ways, and they are taken in turn:
 * [['upper'], ['lower']]. The touches in USUAL_TOUCHES need not be written down.
 */

/** The jobs, in plain words for the reports. */
export const JOBS = {
  open: 'Open a word',
  markAndGoOn: 'Choose Learning and go on',
  markKnownAndGoOn: 'Choose Known and go on',
  skip: 'Go on without a level',
  wrongNext: 'Go one word too far, and back',
  wrongLevel: 'Change Known, chosen by mistake, to Learning',
  sentence: 'Read the sentence in English',
  listen: 'Listen to the word',
  ignore: 'Ignore a word',
  close: 'Close',
};

/**
 * Fifty words in a row. How often each job comes is assumed: most words get a level, a few are passed by, and now and
 * then something slips. The jobs are spread evenly, so that no design is lucky with the order.
 */
export const FIFTY_WORDS = { words: 50, often: { open: 5, markAndGoOn: 25, markKnownAndGoOn: 13, skip: 12, wrongNext: 3, wrongLevel: 2, sentence: 8, listen: 5, ignore: 2, close: 5 } };

/** On every page alike: a press on a word in the text, and scrolling. As shares of the page's width and height. */
const USUAL_TOUCHES = [
  { move: 'word', at: [0.5, 0.42], w: 60, h: 28 },
  { move: 'scroll', at: [0.5, 0.55], w: 60, h: 60, to: [0.5, 0.42] },
];

/** All touches of a design, with the usual ones it does not draw itself. */
export function touchesOf({ page, touches }) {
  const drawn = new Set(touches.map((t) => t.move));
  const place = ([x, y]) => ({ x: x * page.width, y: y * page.height });
  const usual = USUAL_TOUCHES.filter((t) => !drawn.has(t.move)).map(({ move, at, w, h, to }) => ({ move, ...place(at), w, h, ...(to && { to: place(to) }) }));
  return [...touches, ...usual];
}

/** The ways a job can go in a design. Known is chosen like Learning unless the design says otherwise. */
export function waysOf(design, job) {
  const steps = design.steps[job] ?? (job === 'markKnownAndGoOn' ? design.steps.markAndGoOn : undefined);
  if (!steps) return [];
  return Array.isArray(steps[0]) ? steps : [steps];
}

/** Every job of the session in order, each kind spread evenly over it. */
export function jobsInOrder(session = FIFTY_WORDS) {
  const jobs = Object.entries(session.often).flatMap(([job, times], kind) =>
    // An opened word comes before the others of its stretch, and closing comes after them.
    Array.from({ length: times }, (_, i) => ({ job, at: (i + (job === 'open' ? 0 : job === 'close' ? 0.99 : 0.5)) / times, kind })),
  );
  return jobs.sort((a, b) => a.at - b.at || a.kind - b.kind).map((j) => j.job);
}

/** Says what is wrong with a design's description, or gives an empty list. */
export function faultsInDesign(design) {
  if (!design.page?.width || !design.page?.height) return ['page needs a width and a height'];
  if (!Array.isArray(design.touches)) return ['touches is missing'];
  if (!design.steps?.markAndGoOn) return ['steps needs at least markAndGoOn'];
  const faults = [];
  const names = touchesOf(design).map((t) => t.move);
  for (const name of new Set(names)) if (names.indexOf(name) !== names.lastIndexOf(name)) faults.push(`two touches are called "${name}"`);
  for (const t of design.touches) if (![t.x, t.y].every(Number.isFinite)) faults.push(`touch "${t.move}" needs x and y`);
  for (const job of Object.keys(design.steps)) {
    if (!(job in JOBS)) faults.push(`unknown job "${job}"`);
    for (const move of new Set(waysOf(design, job).flat())) if (!names.includes(move)) faults.push(`"${job}" uses "${move}", which is not among the touches`);
  }
  return faults;
}

/** Jobs a design says nothing about. They are left out of its session, so its result is too kind: the reports say so. */
export const jobsNotDrawn = (design) => Object.keys(JOBS).filter((job) => waysOf(design, job).length === 0);
