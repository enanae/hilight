/** The book's page behind a word panel, moved so that the open word stands at another height. */

const HEIGHTS = 5;
/** Between the text and the first words of a panel lies at least the panel's own edge. */
const PANEL_EDGE = 14;
const SAME_LINE = 6;

const top = (w) => w.y - w.h / 2;
const bottom = (w) => w.y + w.h / 2;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** The lines of the book from top to bottom: where each stands, and its words. */
export function linesOf(words) {
  const lines = [];
  for (const word of words.filter((w) => w.book).sort((a, b) => a.y - b.y)) {
    const last = lines.at(-1);
    if (last && word.y - last.y < SAME_LINE) last.words.push(word);
    else lines.push({ y: word.y, words: [word] });
  }
  return lines;
}

/** The usual distance between two lines. */
export function pitchOf(lines) {
  return median(lines.slice(1).map((line, i) => line.y - lines[i].y));
}

export const lineWith = (lines, place) => lines.reduce((best, line, i) => (Math.abs(line.y - place.y) < Math.abs(lines[best].y - place.y) ? i : best), 0);

const movedBy = (word, dy) => ({ ...word, y: word.y + dy });

/**
 * The scene at several heights of the open word, from the top of the page to just above the panel. A design that always
 * brings the word to one height (`wordStays`) is used as it is drawn, and so is one whose text we cannot read.
 */
export function atEveryHeight(scene) {
  const lines = linesOf(scene.words);
  if (scene.wordStays || lines.length < 3) return [scene];
  const pitch = pitchOf(lines);
  const open = lineWith(lines, scene.looks.word);
  const lineBelow = lines[open + 1]?.y ?? Infinity;
  const isInText = (place) => place.y > scene.looks.word.y && place.y < lineBelow && lineBelow < Infinity;
  const others = scene.words.filter((w) => !w.book);
  const inText = others.filter(isInText);
  const fixed = others.filter((w) => !isInText(w));
  const ceiling = Math.max(0, ...fixed.filter((w) => w.y < lines[0].y).map(bottom));
  const foot = Math.min(scene.page.height, ...fixed.filter((w) => w.y > scene.looks.word.y).map(top)) - PANEL_EDGE;
  const lowestInText = Math.max(0, ...inText.map((w) => bottom(w) - scene.looks.word.y));
  const [highest, lowest] = [ceiling + pitch, foot - Math.max(pitch / 2, lowestInText)];

  return Array.from({ length: HEIGHTS }, (_, n) => {
    const y = highest + ((lowest - highest) * n) / (HEIGHTS - 1);
    const by = y - lines[open].y;
    const place = (index) => {
      const known = lines[index];
      if (known) return known.words.map((w) => movedBy(w, by));
      const again = lines[((index % lines.length) + lines.length) % lines.length];
      const end = index < 0 ? lines[0].y + index * pitch : lines.at(-1).y + (index - lines.length + 1) * pitch;
      return again.words.map((w) => movedBy(w, end - again.y + by));
    };
    const book = Array.from({ length: 3 * lines.length }, (_, i) => place(i - lines.length)).flat().filter((w) => top(w) > ceiling && bottom(w) < foot + PANEL_EDGE / 2);
    const moveLook = (look, name) => (name === 'word' || isInText(look) ? movedBy(look, by) : look);
    const looks = Object.fromEntries(Object.entries(scene.looks).map(([name, look]) => [name, moveLook(look, name)]));
    return { ...scene, words: [...book, ...inText.map((w) => movedBy(w, by)), ...fixed], looks };
  });
}
