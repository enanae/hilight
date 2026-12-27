import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arrangementIn, definitionPlace, hasOnlyIcons, isOnPanel, lineEnd, lineOrder, mergeArrangements, readArrangements, rowsByPlace, scopeIn, underMore, withPanel, type PanelArrangement } from '../src/word-panel/arrangement';
import { READY_MADE, readyMadeName, type ReadyMadeName } from '../src/word-panel/ready-made';

const PANEL: PanelArrangement = {
  wordSize: 1,
  textSize: 1,
  line: [{ id: 'word' }, { id: 'listen', look: 'icon' }, { id: 'definition', place: 'beside' }, { id: 'page', look: 'icon', side: 'end' }],
  article: true,
  form: true,
  reading: true,
  always: ['sentence'],
  rows: [[{ id: 'more', look: 'text' }], [{ id: 'levels', look: 'text' }], [{ id: 'moves', look: 'text' }, { id: 'close', look: 'text' }]],
};
const stored = (all: unknown) => readArrangements(JSON.parse(JSON.stringify({ all })));

describe('a word panel the reader has put together', () => {
  it('is read back as it was stored', () => {
    expect(stored(PANEL)).toEqual({ all: PANEL });
  });

  it('is left out when it could not be used', () => {
    const withRows = (rows: unknown) => ({ ...PANEL, rows });
    const unusable: [string, unknown][] = [
      ['nothing', null],
      ['no levels', withRows([[{ id: 'moves', look: 'text' }]])],
      ['no moves', withRows([[{ id: 'levels', look: 'text' }]])],
      ['an empty row', withRows([...PANEL.rows, []])],
      ['a button of another version', withRows([...PANEL.rows, [{ id: 'sing', look: 'text' }]])],
      ['a look of another version', withRows([...PANEL.rows, [{ id: 'fix', look: 'round' }]])],
      ['the same button twice', withRows([...PANEL.rows, [{ id: 'page', look: 'text' }]])],
      ['no word', { ...PANEL, line: [] }],
      ['the levels on the line of the word', { ...PANEL, line: [...PANEL.line, { id: 'levels', look: 'icon' }] }],
      ['information of another version', { ...PANEL, always: ['weather'] }],
    ];
    for (const [what, value] of unusable) expect(stored(value), what).toEqual({});
  });

  it('can be for one language, and otherwise for all', () => {
    const danish = { ...PANEL, wordSize: 3 as const };
    const kept = readArrangements({ all: PANEL, only: { da: danish, fr: 'broken' } });
    expect(arrangementIn(kept, 'da')).toEqual(danish);
    expect(arrangementIn(kept, 'fr')).toEqual(PANEL);
    expect(arrangementIn({ only: { da: danish } }, 'es')).toBeNull();
  });

  it('has the dictionary form after the word, or after Listen beside the word', () => {
    const ids = (panel: PanelArrangement | null) => lineOrder(panel).map((slot) => (typeof slot === 'string' ? slot : slot.id));
    expect(ids(null)).toEqual(['word', 'listen', 'form', 'definition']);
    expect(ids(PANEL)).toEqual(ids(null));
    expect(ids({ ...PANEL, line: [{ id: 'listen', look: 'icon' }, { id: 'word' }, { id: 'definition', place: 'below' }] })).toEqual(['listen', 'word', 'form', 'definition']);
    expect(ids({ ...PANEL, form: false })).toEqual(['word', 'listen', 'definition']);
    expect(lineEnd(PANEL).map((button) => button.id)).toEqual(['page']);
  });

  it('has everything that is not on it under More about this word', () => {
    expect(underMore(PANEL)).toEqual({ info: ['definitions', 'times'], buttons: ['fix', 'list', 'ignore'] });
    expect(isOnPanel(PANEL, 'sentence')).toBe(true);
    expect(isOnPanel(PANEL, 'definitions')).toBe(false);
  });

  it('says where the definition is', () => {
    expect(definitionPlace(PANEL)).toBe('beside');
    expect(definitionPlace({ ...PANEL, line: [{ id: 'word' }] })).toBeNull();
  });

  it('has a foot from the first row with the levels, the moves or Close', () => {
    expect(rowsByPlace(PANEL)).toEqual({ above: PANEL.rows.slice(0, 1), foot: PANEL.rows.slice(1) });
  });

  it('knows a row of icons, which does not fill the width', () => {
    expect(hasOnlyIcons([{ id: 'fix', look: 'icon' }, { id: 'close', look: 'icon' }])).toBe(true);
    expect(hasOnlyIcons([{ id: 'fix', look: 'icon' }, { id: 'close', look: 'text' }])).toBe(false);
    expect(hasOnlyIcons([{ id: 'levels', look: 'icon' }])).toBe(false);
  });
});

describe('choosing a panel', () => {
  it('for one language leaves the other languages as they were', () => {
    const kept = withPanel({ all: PANEL }, 'da', READY_MADE.less, 'language');
    expect([arrangementIn(kept, 'da'), arrangementIn(kept, 'es')]).toEqual([READY_MADE.less, PANEL]);
    expect([scopeIn(kept, 'da'), scopeIn(kept, 'es')]).toEqual(['language', 'all']);
  });

  it('for all languages is also for the open one, and leaves the others that have their own', () => {
    const kept = withPanel({ only: { da: PANEL, ko: PANEL } }, 'da', READY_MADE.large, 'all');
    expect(kept).toEqual({ all: READY_MADE.large, only: { ko: PANEL } });
  });

  it("can be HiLight's own, for one language too", () => {
    const kept = readArrangements(JSON.parse(JSON.stringify(withPanel({ all: PANEL }, 'da', null, 'language'))));
    expect([arrangementIn(kept, 'da'), arrangementIn(kept, 'es')]).toEqual([null, PANEL]);
  });

  it('keeps a panel for a language that a restored backup has none for', () => {
    const here = { all: PANEL, only: { da: PANEL, ko: PANEL } };
    expect(mergeArrangements(here, { all: READY_MADE.less, only: { ko: READY_MADE.large } })).toEqual({ all: READY_MADE.less, only: { da: PANEL, ko: READY_MADE.large } });
    expect(mergeArrangements(here, { only: { es: READY_MADE.less } })).toEqual({ all: PANEL, only: { ...here.only, es: READY_MADE.less } });
    expect(mergeArrangements({}, { all: PANEL })).toEqual({ all: PANEL });
  });

  it('has ready-made ones that can be stored, and are known again also with other letter sizes', () => {
    for (const [name, panel] of Object.entries(READY_MADE) as [ReadyMadeName, PanelArrangement][]) {
      expect(stored(panel), name).toEqual({ all: panel });
      expect(readyMadeName(panel)).toBe(name);
    }
    expect(readyMadeName({ ...READY_MADE.less, wordSize: 3 })).toBe('less');
    expect(readyMadeName(PANEL)).toBeNull();
  });
});

describe('who has their own word panel', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.setItem('hilight-word-panel', JSON.stringify({ all: PANEL }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  async function panelOn(hostname: string, devCommit = '') {
    vi.stubGlobal('location', { ...window.location, hostname });
    vi.stubGlobal('__DEV_COMMIT__', devCommit);
    const { ownArrangement } = await import('../src/app/own-word-panel');
    return ownArrangement('es');
  }

  it('is nobody on the published site, whatever is stored', async () => {
    expect(await panelOn('enanae.github.io')).toBeNull();
  });

  it('is a reader of the dev site, and the tests', async () => {
    expect(await panelOn('hilight-dev.example', 'abc1234')).toEqual(PANEL);
    expect(await panelOn('localhost')).toEqual(PANEL);
  });
});
