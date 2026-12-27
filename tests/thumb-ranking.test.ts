/** The ranking of the app's pages by thumb strain (tools/thumb-ranking.mjs), on made-up places. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { CATALOG } from '../e2e/screens-catalog.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { HOW_OFTEN, PAGES } from '../tools/thumb/app-pages.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { taskOf } from '../tools/thumb/app-tasks.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { rankPages } from '../tools/thumb/rank-pages.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { rankingPage } from '../tools/thumb/ranking-report.mjs';

const button = (name: string, x: number, y: number) => ({ name, hit: { x: x - 60, y: y - 22, w: 120, h: 44 } });
const PLACES = [
  { file: '01-panel.png', viewport: { width: 393, height: 793 }, controls: [button('Next word', 197, 600), button('Next', 197, 500), button('Close', 197, 733)] },
  { file: '02-far.png', viewport: { width: 393, height: 793 }, controls: [button('Name <of> the book', 60, 45)] },
];
const page = (id: string, picture: string, presses: unknown[]) => ({ id, name: id, group: 'Reading', often: 'day', task: 'A task', picture, presses });
const SMALL_APP = [page('word-panel', 'panel', ['Next']), page('far', 'far', ['Name']), page('long', 'panel', ['Next', 'Next', 'Next', 'Close'])];

describe('a task', () => {
  it('takes the button called exactly so before one whose name only starts so', () => {
    expect(taskOf(SMALL_APP[0], PLACES).design.touches).toMatchObject([{ move: 'Next', y: 500 }]);
  });

  it('says which buttons there are when one has gone from the app', () => {
    expect(() => taskOf(page('gone', 'panel', ['Previous']), PLACES)).toThrow('"Previous" is not in "panel": Next word, Next, Close');
  });
});

describe('the ranking', () => {
  const rows = rankPages(SMALL_APP, PLACES, {}, 20);

  it('puts one press in an easy place first, and tells pages apart only when it is sure', () => {
    expect(rows[0].page.id).toBe('word-panel');
    expect(rows[0].besideWordPanel).toBe('same');
    expect(rows.slice(1).map((r: { besideWordPanel: string }) => r.besideWordPanel)).toEqual(['harder', 'harder']);
  });

  it('makes a page that names every page of the app, with names written safely', () => {
    const tasks = new Map(SMALL_APP.map((p) => [p.id, taskOf(p, PLACES)]));
    const html = rankingPage(rows, tasks, new Map());
    for (const { name } of SMALL_APP) expect(html).toContain(`<b>${name}</b>`);
  });
});

describe('the pages of the app', () => {
  it('are measured in pictures that the screen catalog has', () => {
    const pictures = new Set(CATALOG.map(([, stem]: string[]) => stem));
    const used = PAGES.flatMap((p: { picture: string; presses?: { picture?: string }[]; ways?: { picture?: string }[][] }) => [p.picture, ...(p.ways ?? [p.presses ?? []]).flat().flatMap((press) => press.picture ?? [])]);
    // Settings and Help are taken in several screenfuls: "settings-3".
    for (const picture of used) expect(pictures).toContain(picture.replace(/^(settings|help)-\d+$/, '$1'));
  });

  it('each have a name of their own and say how often their task is done', () => {
    expect(new Set(PAGES.map((p: { id: string }) => p.id)).size).toBe(PAGES.length);
    for (const p of PAGES) expect(HOW_OFTEN).toHaveProperty(p.often);
  });
});
