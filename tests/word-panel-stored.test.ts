/** The word panels a reader keeps: which is in use where, what a change begins, and what is read back (src/word-panel/stored-panels.ts). */
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeAway } from '../src/word-panel/moves';
import { isIn } from '../src/word-panel/panel';
import { STARTING_PANELS } from '../src/word-panel/starting-panels';
import { choicesIn, isUnsaved, mergePanels, panelIn, readPanels, scopeIn, withChange, withChoice, withLetterSize, withoutSaved, withSaved, withScope, writePanels, type StoredPanels } from '../src/word-panel/stored-panels';

const { small, standard, full } = STARTING_PANELS;
const mine = takeAway(standard, 'ignore', 369);
const other = takeAway(full, 'forms', 369);
/** The reader's own panels: the one kept while another is in use, and the one before it. */
const ownIn = (stored: StoredPanels, language: string) => {
  const kept = (from: string) => choicesIn(stored, language).find((one) => one.from === from && !one.isNow)?.panel ?? null;
  return { own: kept('own'), earlier: kept('earlier') };
};
const again = (stored: StoredPanels) => readPanels(JSON.parse(writePanels(stored)));

describe('which panel is in use', () => {
  it('is none until the reader chooses one', () => {
    expect(panelIn({}, 'es')).toBeNull();
  });

  it('is the same in every book until one language gets its own', () => {
    const all = withChoice({}, 'es', small);
    expect(panelIn(all, 'da')).toEqual(small);
    const spanish = withChoice(withScope(all, 'es', 'language'), 'es', full);
    expect([panelIn(spanish, 'es'), panelIn(spanish, 'da')]).toEqual([full, small]);
  });

  it('is used in all books when the reader says so, and the own panel it takes the place of is kept', () => {
    const spanish = withChoice(withScope(withChange({}, 'es', mine), 'es', 'language'), 'es', full);
    const all = withScope(spanish, 'es', 'all');
    expect([panelIn(all, 'es'), panelIn(all, 'da'), scopeIn(all, 'es')]).toEqual([full, full, 'all']);
    expect(ownIn(all, 'da').earlier).toEqual(mine);
  });

  it('keeps the size of the letters when another panel is chosen', () => {
    expect(panelIn(withChoice(withLetterSize({}, 'es', 3), 'es', small), 'es')).toEqual({ ...small, letters: 3 });
  });
});

describe("the reader's own panel", () => {
  it('waits while another is in use, and is not lost', () => {
    const away = withChoice(withChange({}, 'es', mine), 'es', full);
    expect(ownIn(away, 'es').own).toEqual(mine);
    const back = withChoice(away, 'es', mine);
    expect(panelIn(back, 'es')).toEqual(mine);
    expect(ownIn(back, 'es')).toEqual({ own: null, earlier: null });
  });

  it('is kept as the earlier one when a change to another panel begins a new one', () => {
    const changed = withChange(withChoice(withChange({}, 'es', mine), 'es', full), 'es', other);
    expect(panelIn(changed, 'es')).toEqual(other);
    expect(ownIn(changed, 'es').earlier).toEqual(mine);
  });

  it('is one and the same through many changes', () => {
    const twice = withChange(withChange({}, 'es', mine), 'es', takeAway(mine, 'close', 369));
    expect(ownIn(twice, 'es')).toEqual({ own: null, earlier: null });
  });
});

describe('panels with a name', () => {
  const saved = withSaved(withChange({}, 'es', mine), 'es', 'For novels');

  it('are saved, and no longer lost when another is chosen', () => {
    expect(isUnsaved(saved, mine)).toBe(false);
    expect(ownIn(withChoice(saved, 'es', small), 'es').own).toBeNull();
    expect(saved.saved).toEqual([{ name: 'For novels', panel: mine }]);
  });

  it('are not changed by moving things', () => {
    expect(withChange(saved, 'es', other).saved).toEqual(saved.saved);
  });

  it('can get another name, and be replaced', () => {
    expect(withSaved(saved, 'es', 'Novels', 'For novels').saved).toEqual([{ name: 'Novels', panel: mine }]);
    expect(withSaved(withChange(saved, 'es', other), 'es', 'For novels').saved).toEqual([{ name: 'For novels', panel: other }]);
  });

  it('stay in use when they are deleted', () => {
    const deleted = withoutSaved(saved, 'For novels');
    expect(panelIn(deleted, 'es')).toEqual(mine);
    expect(isUnsaved(deleted, mine)).toBe(true);
  });
});

describe('the panels to choose between', () => {
  const names = (stored: StoredPanels) => choicesIn(stored, 'es').map(({ from, name }) => name ?? from);
  const now = (stored: StoredPanels) => choicesIn(stored, 'es').findIndex(({ isNow }) => isNow);
  const everything = withChange(withChoice(withSaved(withChange({}, 'es', mine), 'es', 'For novels'), 'es', full), 'es', other);
  const all = withChange(withChoice(everything, 'es', small), 'es', takeAway(small, 'close', 369));

  it('are those from HiLight at first, with the one that is suggested in use', () => {
    expect([names({}), now({})]).toEqual([['small', 'standard', 'full'], 1]);
  });

  it('are all found by going from one to the next, and none is lost on the way', () => {
    const order = ['small', 'standard', 'full', 'own', 'earlier', 'For novels'];
    let stored = all;
    for (let step = 0; step < 2 * order.length; step++) {
      expect(names(stored)).toEqual(order);
      const at = now(stored);
      stored = withChoice(stored, 'es', choicesIn(stored, 'es')[(at + 1) % order.length]!.panel);
      expect(now(stored)).toBe((at + 1) % order.length);
    }
  });

  it('still have the own panel that waited, when the saved one in use is deleted', () => {
    const onSaved = withChoice(all, 'es', mine);
    const { own } = ownIn(onSaved, 'es');
    const deleted = withoutSaved(onSaved, 'For novels');
    expect(names(deleted)).toEqual(['small', 'standard', 'full', 'own', 'earlier']);
    expect([panelIn(deleted, 'es'), ownIn(deleted, 'es').earlier]).toEqual([mine, own]);
  });
});

describe('what is read back', () => {
  it('is what was stored', () => {
    const stored = withSaved(withScope(withChange(withLetterSize({}, 'es', 2), 'es', mine), 'es', 'language'), 'es', 'For novels');
    expect(again(stored)).toEqual(stored);
  });

  it.each([null, 'x', 7, [], { all: 'hilight' }, { all: { now: { rows: 3 } } }, { saved: [{ name: '' }] }])('is nothing from %j', (stored) => {
    expect(readPanels(stored)).toEqual({});
  });

  it('leaves out what is not known, stands where it cannot, or comes twice', () => {
    const strange = { ...standard, line: [...standard.line, { id: 'levels', look: 'icon' }, { id: 'dance', look: 'icon' }], shown: ['sentence', 'close', 'sentence'], rows: [...standard.rows, [{ id: 'ignore', look: 'full' }]] };
    const panel = panelIn(readPanels({ all: { now: strange } }), 'es')!;
    expect(panel.line).toEqual(standard.line);
    expect(panel.shown).toEqual(['sentence']);
    expect(panel.rows.flat().filter(({ id }) => id === 'sentence')).toEqual([]);
  });

  it('gives back what no panel can be without', () => {
    const without = { ...standard, line: [], rows: [] };
    const panel = panelIn(readPanels({ all: { now: without } }), 'es')!;
    for (const id of ['word', 'levels', 'previous', 'next'] as const) expect(isIn(panel, id), id).toBe(true);
  });
});

describe('a panel that is stored and read again', () => {
  it('is the same, whatever has been taken away', () => {
    for (const id of ['definition', 'sentence', 'listen', 'ignore', 'more', 'close'] as const) {
      const stored = { all: { now: takeAway(standard, id, 369) } };
      expect(again(stored)).toEqual(stored);
    }
  });
});

describe('a panel that comes with HiLight', () => {
  it('is stored by its name, so that a reader who uses it gets what a later version improves', () => {
    const stored = withLetterSize(withChoice({}, 'es', small), 'es', 3);
    expect(JSON.parse(writePanels(stored))).toEqual({ all: { now: { from: 'small', letters: 3 } } });
    expect(panelIn(again(stored), 'es')).toEqual({ ...small, letters: 3 });
  });
});

describe('the panel in use', () => {
  const oneInUse = (stored: StoredPanels, language: string) => choicesIn(stored, language).filter(({ isNow }) => isNow).map(({ panel }) => panel);

  it('can always be found among the panels to choose between, and none that waits is lost', () => {
    const unknown = readPanels({ all: { now: other, own: mine } });
    expect(oneInUse(unknown, 'es')).toEqual([other]);
    expect(ownIn(unknown, 'es').earlier).toEqual(mine);

    const novels = withSaved(withChange({}, 'es', mine), 'es', 'Novels');
    const inUse: StoredPanels = { ...novels, all: { now: mine, own: takeAway(small, 'listen', 369) }, only: { fr: { now: other } } };
    const replaced = withSaved(inUse, 'fr', 'Novels');
    expect(oneInUse(replaced, 'es')).toEqual([mine]);
    expect(oneInUse(mergePanels(inUse, { saved: [{ name: 'Novels', panel: other }] }), 'es')).toEqual([mine]);
  });
});

describe('panels from a backup', () => {
  it('with another name since then come once, or the arrow would stop at the first of the two', () => {
    const named = (name: string) => withSaved(withChange({}, 'es', mine), 'es', name);
    expect(mergePanels(named('B'), named('A')).saved?.map(({ name }) => name)).toEqual(['A']);
  });

  it('come in place of those with the same name or language, and the others stay', () => {
    const here = withSaved(withSaved({ all: { now: mine }, only: { fr: { now: small } } }, 'es', 'Novels'), 'es', 'Short stories');
    const backup: StoredPanels = { all: { now: full }, only: { ko: { now: small } }, saved: [{ name: 'Novels', panel: other }] };
    const merged = mergePanels(here, backup);
    expect(merged.all?.now).toEqual(full);
    expect(Object.keys(merged.only ?? {}).sort()).toEqual(['fr', 'ko']);
    expect(merged.saved).toEqual([{ name: 'Short stories', panel: mine }, { name: 'Novels', panel: other }]);
  });
});

describe('who has their own word panel', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.setItem('hilight-word-panel', JSON.stringify({ all: { now: mine } }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  async function panelOn(hostname: string, devCommit = '') {
    vi.stubGlobal('location', { ...window.location, hostname });
    vi.stubGlobal('__DEV_COMMIT__', devCommit);
    const { ownPanel } = await import('../src/app/own-word-panel');
    return ownPanel('es');
  }

  it('is nobody on the published site, whatever is stored', async () => {
    expect(await panelOn('enanae.github.io')).toBeNull();
  });

  it('is a reader of the dev site, and the tests', async () => {
    expect(await panelOn('hilight-dev.example', 'abc1234')).toEqual(mine);
    expect(await panelOn('localhost')).toEqual(mine);
  });
});
