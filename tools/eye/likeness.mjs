/** How much two words on the screen look alike, from 0 (nothing in common) to 1 (the same look). */

const SAME_COLOUR = 8;
const SAME_INK = 60;
const SAME_SIZE = 1.12;
/** Words further apart than this share of their size stand apart from each other. It is more than the space between two lines. */
const APART = 0.75;
/** A surface that fills this much of the screen is the page itself. */
const WHOLE_SCREEN = 0.9;

const colourDistance = (a, b) => Math.hypot(...a.map((c, i) => c - b[i]));
const edgeGap = (a, b, side, size) => Math.abs(a[side] - b[side]) - (a[size] + b[size]) / 2;

/** The large surface a word belongs to: the page of the book, a card, a panel. */
function regionOf(word, scene) {
  const [page] = scene.surfaces;
  const own = word.surfaces.find((s) => scene.surfaces[s].h * scene.surfaces[s].w < WHOLE_SCREEN * page.h * page.w);
  return own ?? 0;
}

/** Which words stand together, with no more than the usual space between them: a number for each word. */
function clustersOf(words) {
  const cluster = words.map(() => -1);
  const near = (a, b) => {
    const reach = APART * Math.min(a.size, b.size);
    return edgeGap(a, b, 'y', 'h') < reach && edgeGap(a, b, 'x', 'w') < reach;
  };
  words.forEach((_, first) => {
    if (cluster[first] >= 0) return;
    const open = [first];
    cluster[first] = first;
    while (open.length) {
      const word = words[open.pop()];
      words.forEach((other, i) => {
        if (cluster[i] < 0 && near(word, other)) {
          cluster[i] = first;
          open.push(i);
        }
      });
    }
  });
  return cluster;
}

/** The scene's words with what likeness needs to know about their surroundings. */
export function withSurroundings(scene) {
  const clusters = clustersOf(scene.words);
  return scene.words.map((word, i) => {
    const region = regionOf(word, scene);
    return { ...word, region, regionColour: scene.surfaces[region].colour, background: scene.surfaces[word.surfaces.at(-1)].colour, cluster: clusters[i] };
  });
}

/** How strongly two words belong to the same surface: 1 when nothing parts them, 0 when each lies on a colour of its own. */
function togetherness(a, b, v) {
  if (a.region !== b.region && colourDistance(a.regionColour, b.regionColour) >= SAME_COLOUR) return 0;
  return a.region === b.region && a.cluster === b.cluster ? 1 : 1 - v.lineOnlyBreak;
}

export function likeness(a, b, v) {
  const shared = [
    Math.max(a.size, b.size) / Math.min(a.size, b.size) < SAME_SIZE,
    a.bold === b.bold,
    a.family === b.family,
    colourDistance(a.ink, b.ink) < SAME_INK,
    a.mark === b.mark,
    colourDistance(a.background, b.background) < SAME_COLOUR,
  ];
  const points = shared.filter(Boolean).length + v.surfaceWeight * togetherness(a, b, v);
  return points / (shared.length + v.surfaceWeight);
}
