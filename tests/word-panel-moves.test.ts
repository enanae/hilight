/** What stands where on a word panel the reader arranges, and what gives way to what (src/word-panel). */
import { describe, expect, it } from 'vitest';
import { changeFor } from '../src/word-panel/both-kinds';
import { add, move, putBack, takeAway, withLetters, withLook, without } from '../src/word-panel/moves';
import { areaWith, footStart, isIn, lookIn, panelFor, rowPlace, rowsToRead, type Area, type Panel } from '../src/word-panel/panel';
import { isButton, isFor, looksOf, PARTS, type Look, type PartId } from '../src/word-panel/parts';
import { fitsInRow } from '../src/word-panel/room';
import { FIXED_PARTS, STARTING_NAMES, STARTING_PANELS } from '../src/word-panel/starting-panels';

const PHONE = 369;
const { small, standard, full } = STARTING_PANELS;
const ids = (row: readonly { id: PartId }[]) => row.map(({ id }) => id);
const rowOf = (panel: Panel, id: PartId) => ids(panel.rows[rowPlace(panel, id)!.row]!);
const idsIn = (area: Area) => [...ids(area.line), ...area.shown, ...ids(area.rows.flat())];
const everythingOn = (panel: Panel) => [...idsIn(panel), ...idsIn(panel.more)].sort();

describe('the panels to start from', () => {
  it.each(STARTING_NAMES)('%s has everything the reader cannot do without, and every part once', (name) => {
    const panel = STARTING_PANELS[name];
    for (const id of FIXED_PARTS) expect(isIn(panel, id), id).toBe(true);
    expect(new Set(everythingOn(panel)).size).toBe(everythingOn(panel).length);
  });

  it('leaves nothing out of Standard and Full: what is not on them is under More', () => {
    const all = (Object.keys(PARTS) as PartId[]).sort();
    expect(everythingOn(standard)).toEqual(all);
    expect(everythingOn(full)).toEqual(all);
  });

  it.each(STARTING_NAMES)('%s fits on a phone', (name) => {
    for (const kind of ['word', 'phrase'] as const) for (const row of panelFor(STARTING_PANELS[name], kind).rows) expect(fitsInRow(row, 1, PHONE)).toBe(true);
  });

  it('begins the lighter foot with the levels', () => {
    expect(footStart(panelFor(standard, 'word'))).toBe(1);
  });
});

describe('moving a part', () => {
  it('puts it where it is let go, and leaves everything else in its place', () => {
    const moved = move(standard, 'ignore', 'icon', 'panel', { on: 'row', row: 3, column: 1 }, PHONE);
    expect(rowOf(moved, 'ignore')).toEqual(['previous', 'ignore', 'next', 'close']);
    expect(without(moved, 'ignore')).toEqual(without(standard, 'ignore'));
  });

  it('makes a button an icon when only the icon fits', () => {
    const moved = move(standard, 'vocabulary', 'name', 'panel', { on: 'row', row: 3, column: 2 }, PHONE);
    expect(lookIn(moved, 'vocabulary')).toBe('icon');
    expect(lookIn(moved, 'close')).toBe('name');
  });

  it('gives it a row of its own when nothing fits, and moves nobody out', () => {
    const moved = move(small, 'sentence', 'name', 'panel', { on: 'row', row: 0, column: 0 }, 300);
    expect(rowOf(moved, 'sentence')).toEqual(['sentence']);
    expect(rowOf(moved, 'levels')).toEqual(['levels']);
  });

  it('keeps the sides in a row of icons in order', () => {
    const alone = move(standard, 'vocabulary', 'icon', 'panel', { on: 'newRow', row: 0, side: 'end' }, PHONE);
    const both = move(alone, 'lists', 'icon', 'panel', { on: 'row', row: 0, column: 1, side: 'start' }, PHONE);
    expect(both.rows[0]).toEqual([
      { id: 'vocabulary', look: 'icon', side: 'end' },
      { id: 'lists', look: 'icon', side: 'end' },
    ]);
  });
});

describe('adding, and taking away', () => {
  it('shows in full what there is to read', () => {
    const added = add(standard, 'forms', PHONE);
    expect(added.shown.at(-1)).toBe('forms');
    expect(isIn(added.more, 'forms')).toBe(false);
  });

  it('puts what is taken away under More, and from there nowhere', () => {
    const under = takeAway(standard, 'sentence', PHONE);
    expect(areaWith(under, 'sentence')).toBe('more');
    expect(areaWith(takeAway(under, 'sentence', PHONE), 'sentence')).toBeNull();
  });

  it('puts nothing under More when there is no More', () => {
    const noMore = takeAway(standard, 'more', PHONE);
    expect(areaWith(noMore, 'forms')).toBeNull();
    expect(areaWith(takeAway(noMore, 'sentence', PHONE), 'sentence')).toBeNull();
  });

  it.each(['sentence', 'ignore', 'close', 'edit', 'definition', 'listen'] as const)('puts %s back exactly where it was', (id) => {
    expect(putBack(takeAway(standard, id, PHONE), id, standard, PHONE)).toEqual(standard);
  });

  it('finds the old neighbour when the row has moved', () => {
    const taken = takeAway(standard, 'ignore', PHONE);
    const moved = move(taken, 'levels', 'name', 'panel', { on: 'newRow', row: 3 }, PHONE);
    expect(rowOf(putBack(moved, 'ignore', standard, PHONE), 'ignore')).toEqual(['previous', 'next', 'ignore', 'close']);
  });
});

describe('another look', () => {
  it('stays in its place while it fits', () => {
    expect(rowPlace(withLook(standard, 'ignore', 'icon', PHONE), 'ignore')).toEqual(rowPlace(standard, 'ignore'));
  });

  it('gets a row of its own, just above, when it is too wide', () => {
    const wide = withLook(standard, 'more', 'both', 280);
    expect(rowOf(wide, 'more')).toEqual(['more']);
    expect(rowPlace(wide, 'more')!.row).toBe(rowPlace(wide, 'sentence')!.row - 1);
  });

  it('is shown in full under the word, and never in a row with others', () => {
    const words = panelFor(standard, 'word');
    const shown = withLook(words, 'sentence', 'full', PHONE);
    expect(shown.shown).toContain('sentence');
    expect(rowOf(shown, 'more')).toEqual(['more']);
    expect(withLook(shown, 'sentence', 'name', PHONE)).toEqual(words);
  });

  // Ane, 29 Dec 2026: the definition left the word's line for a row of its own when the reader chose its icon.
  it('stays on the word\'s line, and moves nothing else there', () => {
    const words = panelFor(standard, 'word');
    for (const look of looksOf('definition').filter(isButton)) {
      const changed = withLook(words, 'definition', look, look === 'icon' ? PHONE : 500);
      expect(ids(changed.line)).toEqual(ids(words.line));
      expect(changed.rows).toEqual(words.rows);
      expect(withLook(changed, 'definition', 'line', PHONE)).toEqual(words);
    }
  });

  it('stays between the same two when it was shown in full', () => {
    const { shown } = panelFor(full, 'word');
    const changed = withLook(panelFor(full, 'word'), 'sentence', 'icon', PHONE);
    expect(changed.shown).toEqual(shown.slice(0, shown.indexOf('sentence')));
    expect(changed.rows.slice(0, 2).map(ids)).toEqual([['sentence'], [shown[shown.indexOf('sentence') + 1]]]);
    expect(lookIn(changed, 'definitions')).toBe('full');
  });
});

describe('the right edge of the word\'s line', () => {
  it('keeps the buttons after the definition when the definition is taken away', () => {
    const beside = move(standard, 'times', 'icon', 'panel', { on: 'line', index: 3 }, PHONE);
    expect(without(beside, 'definition').line.filter(({ side }) => side === 'end').map(({ id }) => id)).toEqual(['times', 'edit']);
  });

  it('is where text after the definition stands too, so that it does not move with the definition', () => {
    const line = move(standard, 'dictionaryForm', 'line', 'panel', { on: 'line', index: 3 }, PHONE).line;
    expect(line.find(({ id }) => id === 'dictionaryForm')).toEqual({ id: 'dictionaryForm', look: 'line', side: 'end' });
  });
});

describe('the dictionary form', () => {
  const lineWith = (panel: Panel) => panel.line.map(({ id, side }) => (side ? `${id} ${side}` : id)).filter((one) => !/article|wordParts|phraseTimes/.test(one));

  it('stands where the reader puts it: between the word and Listen, or under the word', () => {
    const between = move(standard, 'dictionaryForm', 'line', 'panel', { on: 'line', index: 1 }, PHONE);
    expect(lineWith(between)).toEqual(['word', 'dictionaryForm', 'listen', 'definition', 'edit end']);
    expect(lineWith(move(between, 'dictionaryForm', 'line', 'panel', { on: 'line', index: Infinity, side: 'under' }, PHONE))).toEqual(['word', 'listen', 'definition', 'dictionaryForm under', 'edit end']);
  });

  it('keeps its place as an icon', () => {
    expect(lineWith(withLook(standard, 'dictionaryForm', 'icon', PHONE))).toEqual(lineWith(standard));
  });
});

describe('any arrangement', () => {
  it('never loses a part or makes a row too wide, whatever is moved', () => {
    let seed = 7;
    const upTo = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let panel: Panel = standard;
    const before = everythingOn(standard);
    for (let turn = 0; turn < 600; turn++) {
      const movable = (Object.keys(PARTS) as PartId[]).filter((id) => id !== 'word' && looksOf(id).some(isButton));
      const id = movable[upTo(movable.length)]!;
      const looks = looksOf(id).filter(isButton);
      const look: Look = looks[upTo(looks.length)]!;
      const rows = without(panel, id).rows.length;
      const spot = upTo(2) && rows ? { on: 'row' as const, row: upTo(rows), column: upTo(3) } : { on: 'newRow' as const, row: upTo(rows + 1) };
      panel = move(panel, id, look, 'panel', spot, PHONE);
      expect(everythingOn(panel)).toEqual(before);
      for (const row of panel.rows) expect(row.length === 1 || fitsInRow(row, panel.letters, PHONE), JSON.stringify(row)).toBe(true);
    }
  });

  it('has room for the largest letters', () => {
    const large = withLetters(standard, 3, PHONE);
    expect(everythingOn(large)).toEqual(everythingOn(standard));
    for (const row of large.rows) expect(row.length === 1 || fitsInRow(row, 3, PHONE)).toBe(true);
  });
});

describe('what is read together', () => {
  it('goes down to the last text before the levels, also with a button between two texts', () => {
    const foot = [[{ id: 'levels', look: 'name' }]] as const;
    const [button, text] = [[{ id: 'fix', look: 'icon' }], [{ id: 'forms', look: 'full' }]] as const;
    const read = (...rows: Area['rows']) => rowsToRead({ line: [], shown: [], rows: [...rows, ...foot] });
    expect(read(button)).toBe(0);
    expect(read(button, text, button)).toBe(2);
    expect(rowsToRead({ line: [], shown: [], rows: [...foot, text] })).toBe(0);
  });
});

describe('one panel for words and phrases', () => {
  it('shows only what is for the one that is open', () => {
    for (const kind of ['word', 'phrase'] as const) expect(idsIn(panelFor(standard, kind)).every((id) => isFor(id, kind))).toBe(true);
  });

  it('keeps what is only for phrases where it was when the panel for words is changed', () => {
    const changed = changeFor(standard, 'word', (panel) => takeAway(panel, 'ignore', PHONE));
    expect(rowOf(changed, 'wordByWord')).toEqual(['examples', 'wordByWord']);
    expect(isIn(changed, 'phraseTimes')).toBe(true);
    expect(areaWith(changed, 'ignore')).toBe('more');
  });

  it('changes nothing when nothing is changed', () => {
    for (const kind of ['word', 'phrase'] as const) expect(changeFor(standard, kind, (panel) => panel)).toEqual(standard);
  });
});
