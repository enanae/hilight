import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fallBackToBookFamily, markEmptyBlocks, relativeFontSizes } from '../src/reader/section-view';

async function freshState() {
  vi.resetModules();
  return import('../src/app/state');
}

beforeEach(() => localStorage.clear());

describe('the font size setting', () => {
  it('is 18 for a new reader, and is not stored while it is the default', async () => {
    const state = await freshState();
    expect(state.fontSize.value).toBe(18);
    expect(localStorage.getItem(state.FONT_SIZE_KEY)).toBeNull();
    state.fontSize.value = 20;
    expect(localStorage.getItem(state.FONT_SIZE_KEY)).toBe('20');
    // Once chosen, the default is kept as a choice too.
    state.fontSize.value = 18;
    expect(localStorage.getItem(state.FONT_SIZE_KEY)).toBe('18');
  });

  it('gives the new default to a reader whose earlier version stored its own default of 16', async () => {
    localStorage.setItem('hilight-font-size', '16');
    const state = await freshState();
    expect(state.fontSize.value).toBe(18);
    expect(localStorage.getItem(state.FONT_SIZE_KEY)).toBeNull();
  });

  it('keeps a size a reader chose in an earlier version', async () => {
    localStorage.setItem('hilight-font-size', '21');
    const state = await freshState();
    expect(state.fontSize.value).toBe(21);
    expect(localStorage.getItem(state.FONT_SIZE_KEY)).toBe('21');
  });

  it('prefers the size stored now over the earlier one, 16 included', async () => {
    localStorage.setItem('hilight-font-size', '21');
    localStorage.setItem('hilight-text-size', '16');
    const state = await freshState();
    expect(state.fontSize.value).toBe(16);
  });
});

describe('the reading settings', () => {
  it('start as normal spacing, automatic justification and unknown words marked', async () => {
    const state = await freshState();
    expect(state.lineSpacing.value).toBe('normal');
    expect(state.justify.value).toBe('auto');
    expect(state.markUnknown.value).toBe(true);
  });

  it('are read back as stored, and anything else falls back to the default', async () => {
    localStorage.setItem('hilight-line-spacing', 'loose');
    localStorage.setItem('hilight-justify', 'sideways');
    localStorage.setItem('hilight-mark-unknown', 'off');
    const state = await freshState();
    expect(state.lineSpacing.value).toBe('loose');
    expect(state.justify.value).toBe('auto');
    expect(state.markUnknown.value).toBe(false);
  });
});

describe('the switch "Underline unknown words", now the Unknown level having no mark', () => {
  it('stored off: Unknown is "No mark" at load, the rest of the configuration is kept, the old key stays readable', async () => {
    localStorage.setItem('hilight-mark-unknown', 'off');
    localStorage.setItem('hilight-levels', JSON.stringify([
      { id: 0, name: 'Strange', color: 'teal', style: 'highlight' },
      { id: 1, name: 'Nouns', color: 'red', style: 'text' },
      { id: 2, name: 'Known', color: 'green', style: 'none' },
    ]));
    const state = await freshState();
    expect(state.levels.value).toEqual([
      { id: 0, name: 'Strange', color: 'teal', style: 'none' },
      { id: 1, name: 'Nouns', color: 'red', style: 'text' },
      { id: 2, name: 'Known', color: 'green', style: 'none' },
    ]);
    expect(state.markUnknown.value).toBe(false);
    expect(localStorage.getItem('hilight-mark-unknown')).toBe('off');
    expect(JSON.parse(localStorage.getItem('hilight-levels')!)[0].style).toBe('none');
  });

  it('stored off with no configuration of its own: the default levels with Unknown unmarked, stored', async () => {
    localStorage.setItem('hilight-mark-unknown', 'off');
    const state = await freshState();
    expect(state.levels.value[0]).toMatchObject({ name: 'Unknown', color: 'violet', style: 'none' });
    expect(state.levels.value[1]).toMatchObject({ name: 'Learning', style: 'highlight' });
    expect(JSON.parse(localStorage.getItem('hilight-levels')!)[0].style).toBe('none');
  });

  it('happens once: choosing a style for Unknown afterwards marks it, and the old key follows', async () => {
    localStorage.setItem('hilight-mark-unknown', 'off');
    let state = await freshState();
    state.levels.value = state.levels.value.map((l) => (l.id === 0 ? { ...l, style: 'underline' as const } : l));
    expect(state.markUnknown.value).toBe(true);
    expect(localStorage.getItem('hilight-mark-unknown')).toBe('on');
    state = await freshState();
    expect(state.levels.value[0]!.style).toBe('underline');
    expect(state.markUnknown.value).toBe(true);
  });

  it('stored on or absent changes nothing and stores no configuration', async () => {
    for (const stored of ['on', null]) {
      localStorage.clear();
      if (stored) localStorage.setItem('hilight-mark-unknown', stored);
      const state = await freshState();
      expect(state.levels.value[0]!.style).toBe('underline');
      expect(localStorage.getItem('hilight-levels')).toBeNull();
    }
  });
});

describe('the toolbar position', () => {
  it('is at the bottom for a new reader (launch plan A5), and a stored choice is kept', async () => {
    let state = await freshState();
    expect(state.toolbarBottom.value).toBe(true);
    state.toolbarBottom.value = false;
    expect(localStorage.getItem('hilight-toolbar-bottom')).toBe('off');
    state = await freshState();
    expect(state.toolbarBottom.value).toBe(false);
    localStorage.setItem('hilight-toolbar-bottom', 'on');
    state = await freshState();
    expect(state.toolbarBottom.value).toBe(true);
  });
});

describe('going to the next word after marking', () => {
  async function freshWordMode() {
    vi.resetModules();
    return import('../src/app/word-mode');
  }

  it('is on for a new reader (launch plan A5), and a stored choice is kept', async () => {
    let mode = await freshWordMode();
    expect(mode.moveAfterMark.value).toBe(true);
    mode.moveAfterMark.value = false;
    expect(localStorage.getItem(mode.MOVE_AFTER_MARK_KEY)).toBe('off');
    mode = await freshWordMode();
    expect(mode.moveAfterMark.value).toBe(false);
  });
});

describe("the book's font families", () => {
  it("end in the reader's typeface when they name no generic family", () => {
    expect(fallBackToBookFamily('p { font-family: "easypub"; } h1{font-family:Foo, "Bar Baz" !important}')).toBe(
      'p { font-family: "easypub", var(--book-family); } h1{font-family:Foo, "Bar Baz", var(--book-family) !important}',
    );
  });

  it('are left alone when they end in a generic family', () => {
    const css = '.sans { font-family: "Helvetica Neue", Helvetica, sans-serif; } .c { font-family: Courier, monospace } .i { font-family: inherit }';
    expect(fallBackToBookFamily(css)).toBe(css);
  });
});

describe("the book's font sizes", () => {
  it('become em, so that headings follow the reader\'s size', () => {
    expect(relativeFontSizes('h1 { font-size: 2rem; } h2{font-size:24px} h3 { font-size: 15pt !important }')).toBe(
      'h1 { font-size: 2em; } h2{font-size:1.5em} h3 { font-size: 1.25em !important }',
    );
    expect(relativeFontSizes('.a { font-size: x-large } .b { font-size: small; }')).toBe('.a { font-size: 1.5em } .b { font-size: 0.8125em; }');
  });

  it('leaves relative sizes and other properties alone', () => {
    const css = 'p { font-size: 1.2em; margin: 16px; } .s { font-size: smaller } .i { font-size: inherit } .c { font-size: calc(1rem + 2px) }';
    expect(relativeFontSizes(css)).toBe(css);
  });
});

describe("the book's blank lines", () => {
  it('are marked where a paragraph or div holds only line breaks and white space; a scene break with a mark stays', () => {
    const content = document.createElement('div');
    content.innerHTML =
      '<p><br/></p><p> 　<br/><br/> </p><div>\n</div><p>本文</p><p>＊</p><p><img src="a.png"/></p><div><p><br/></p><p>文</p></div>';
    markEmptyBlocks(content);
    const marked = [...content.querySelectorAll('p, div')].map((el) => el.hasAttribute('data-hl-empty'));
    expect(marked).toEqual([true, true, true, false, false, false, false, true, false]);
    // The block with only a picture is marked to be centred.
    expect([...content.querySelectorAll('[data-hl-figure]')].map((el) => el.innerHTML)).toEqual(['<img src="a.png">']);
  });
});
