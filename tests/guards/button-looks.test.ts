// @vitest-environment node
/**
 * One set of buttons (component check, Ane, 22 Dec 2026): there were 6 looks of the main button and 15 of the ordinary
 * one, because each screen wrote its own height and corners. A button's height and corners come from the shared tokens
 * (--control-h, --control-h-small, --answer-h, --button-corners; style guide 7), never from a number written in a rule.
 */
import { describe, expect, it, vi } from 'vitest';

const { readFileSync, readdirSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string; readdirSync(path: string): string[] }>('node:fs');

const STYLES = 'src/styles';

/** A selector that ends on a button: ".btn-primary", ".forget-button", ".panel-nav-back", ".hl-end-banner"... */
const BUTTON = /\.[a-z-]*(btn|btn-(?!arrow)[a-z]+|button|ink-pill|-banner|practice-choice|sort-big|-back|-undo)\)*$/;
const WRITTEN_SIZE = /^\s*(min-height|height|border-radius):[^;]*?(?<![\w.-])(?!0)\d+px/;

/** Each size a button's rule writes as a number, as "selector: line". */
function writtenSizes(css: string): string[] {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors = '', body = '']) => {
    const button = selectors.split(',').map((s) => s.trim()).find((s) => BUTTON.test(s));
    return button === undefined ? [] : body.split('\n').filter((line) => WRITTEN_SIZE.test(line)).map((line) => `${button}: ${line.trim()}`);
  });
}

describe('the heights and corners of buttons', () => {
  it('finds a written height and lets a token through', () => {
    expect(writtenSizes('.a-button {\n  min-height: 48px;\n}')).toEqual(['.a-button: min-height: 48px;']);
    expect(writtenSizes('.a-button {\n  min-height: var(--control-h);\n}\n.a-row {\n  height: 50px;\n}')).toEqual([]);
  });

  it('come from the shared tokens', () => {
    const found = readdirSync(STYLES).filter((name) => name.endsWith('.css')).flatMap((name) => writtenSizes(readFileSync(`${STYLES}/${name}`, 'utf8')));
    expect(found).toEqual([]);
  });
});
