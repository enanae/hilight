import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { appIconLines, appSizes } from '../tools/drawing/app-sizes.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { offTheAppsSizes } from '../tools/drawing/measure.mjs';

type Fault = { kind: string; size: number | string; count: number; where: string[] };

const LINE_HEIGHT = 18;
const HEIGHT_OF = (e: Element) => Number((e as HTMLElement).dataset.h ?? 200);

/** jsdom lays nothing out: an element is as high as its data-h says, and its text has as many lines as data-lines. */
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return new DOMRect(0, 0, 200, HEIGHT_OF(this));
  });
  Range.prototype.getClientRects = function () {
    const lines = Number((this.startContainer as HTMLElement).dataset.lines ?? 1);
    return Array.from({ length: lines }, (_, i) => new DOMRect(0, i * LINE_HEIGHT, 100, LINE_HEIGHT)) as unknown as DOMRectList;
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

function faultsIn(html: string, options = {}): string[] {
  document.body.innerHTML = html;
  const faults: Fault[] = offTheAppsSizes({ sizes: appSizes('phone'), iconLines: appIconLines(), ...options });
  return faults.map((fault) => `${fault.kind}: ${fault.size}`);
}

describe('the sizes the app has', () => {
  it('reads the phone and the laptop from the same tokens', () => {
    expect(appSizes('phone').letters).toEqual([13, 15, 17, 20, 28]);
    expect(appSizes('laptop').letters).toEqual([12, 14, 16, 18, 24]);
    expect(appSizes('phone').between).toEqual([4, 8, 16, 24]);
  });

  it('counts the cells of a joined row among the heights of a button', () => {
    expect(appSizes('phone').buttons).toEqual([36, 40, 44, 50]);
  });

  it('allows letters that the reader has made larger', () => {
    expect(appSizes('phone', { times: [2] }).letters).toContain(26);
  });

  it('knows no other screen', () => {
    expect(() => appSizes('watch')).toThrow('not "watch"');
  });
});

describe('a drawing compared with the app', () => {
  it('finds nothing in a drawing that keeps to the sizes', () => {
    expect(faultsIn('<div style="font-size:15px;padding-left:12px;margin-top:8px">Known</div><button data-h="44" style="font-size:17px">Next</button>')).toEqual([]);
  });

  it('finds letters, spaces and corners that the app does not have', () => {
    expect(faultsIn('<div style="font-size:14.5px;margin-top:10px;padding-left:7px;border-top-left-radius:14px">Known</div>')).toEqual(['corner: 14', 'letters: 14.5', 'space between things: 10', 'space inside a thing: 7']);
  });

  it('lets a button be higher only where its text takes more than one line', () => {
    expect(faultsIn('<button data-h="47" style="font-size:15px">Next</button>')).toEqual(['height of a button: 47']);
    expect(faultsIn('<button data-h="47" data-lines="2" style="font-size:15px">Vocabulary page</button>')).toEqual([]);
  });

  it('allows two weights of letters', () => {
    expect(faultsIn('<div style="font-size:15px;font-weight:600">Known</div><div style="font-size:15px;font-weight:500">Known</div>')).toEqual(['weight of letters: 500']);
  });

  it('wants one size of letters on buttons side by side, and lets their captions be smaller', () => {
    const button = (px: number, more = '') => `<span><button data-h="44" style="font-size:${px}px">Next${more}</button></span>`;
    expect(faultsIn(`<div>${button(17)}${button(15)}</div>`)).toEqual(['letters on buttons side by side: 15 and 17']);
    expect(faultsIn(`<div>${button(15)}${button(15, '<small style="font-size:13px">once</small>')}</div>`)).toEqual([]);
  });

  it("knows the app's icons, however their numbers are written", () => {
    expect(faultsIn('<svg><path d="M6 14.500l6-6 6 6"/></svg>')).toEqual([]);
    expect(faultsIn('<svg><path d="M12 7.750v13M8.500 11h7M4 12.750a8 8 0 0 0 16 0"/></svg>'), "one of the word panel's own").toEqual([]);
    expect(faultsIn('<svg><path d="M1 1h7"/></svg>')).toEqual(['icon the app does not have: M1 1h7']);
  });

  it('looks only where it is told to', () => {
    const page = '<div style="font-size:11px">About</div><div class="phone"><div style="font-size:15px">Known</div><div class="text" style="font-size:19px">leña</div></div>';
    expect(faultsIn(page, { inside: '.phone', skip: '.text' })).toEqual([]);
    expect(faultsIn(page, { inside: '.phone' })).toEqual(['letters: 19']);
  });
});
