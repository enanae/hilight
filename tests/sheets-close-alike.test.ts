// @vitest-environment node
/**
 * Every sheet closes in the same ways because every sheet uses the one shared part for it (use-sheet.ts). On
 * 25 Dec 2026 each had its own copy, and four had forgotten the phone's Back. This fails when a new sheet, or a new
 * listener for Escape, goes its own way; e2e/sheets-close-alike.e2e.mjs tries the ways out in the running app.
 */
import { describe, expect, it, vi } from 'vitest';

// Typed by hand: the project has no @types/node.
const { readdirSync, readFileSync } = await vi.importActual<{
  readdirSync(path: string, options: { recursive: true; encoding: 'utf8' }): string[];
  readFileSync(path: string, encoding: 'utf8'): string;
}>('node:fs');

const APP = 'src/app';
const files = readdirSync(APP, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => ({ file, code: readFileSync(`${APP}/${file}`, 'utf8') }));

/** What draws a handle or calls itself a dialog, and closes through something other than use-sheet.ts. */
const CLOSED_ELSEWHERE: Record<string, string> = {
  'components/Modal.tsx': 'the frame of the whole places: Back goes one step inside a place first',
  'components/TocPanel.tsx': 'a side panel: Escape is taken in shortcuts.ts',
  'components/DefinitionPopup.tsx': 'the word panel: its own drag, and Escape in shortcuts.ts',
  'components/vocab/SheetFrame.tsx': "a page inside Vocabulary: a step of VocabPanel.tsx's own",
  'components/frame/PanelWaiting.tsx': 'stands in while a place loads',
  'components/frame/FrameParts.tsx': 'draws the handle',
};

const isSheet = (code: string) => /<FrameHandle|role="dialog"|class="[^"]*frame-sheet/.test(code);
const usesSharedClosing = (code: string) => /\buseSheet(Closes)?\(/.test(code);

describe('every sheet closes in the same ways', () => {
  const sheets = files.filter(({ file, code }) => file.endsWith('.tsx') && isSheet(code));

  it('finds the sheets it checks', () => {
    expect(sheets.length).toBeGreaterThan(10);
  });

  for (const { file, code } of sheets.filter(({ file }) => !(file in CLOSED_ELSEWHERE))) {
    it(`${file} closes through use-sheet.ts`, () => {
      expect(usesSharedClosing(code)).toBe(true);
    });
  }

  it('only escape.ts and the shortcuts listen to the window for Escape', () => {
    // By itself, or through use-key-down.ts.
    const listensToWindow = /window\.addEventListener\('keydown'|useKeyDown\([^)]*window: true/;
    const listening = files.filter(({ code }) => listensToWindow.test(code) && /'Escape'/.test(code)).map(({ file }) => file);
    // The sheet over a practice card and the word list both let Escape through to what is open (escape.ts).
    expect(listening.sort()).toEqual(['components/practice/PracticeSheet.tsx', 'components/vocab/use-list-keys.ts', 'escape.ts']);
  });
});
