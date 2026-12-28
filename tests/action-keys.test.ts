/**
 * One key for one action, everywhere (Ane, 17 Dec 2026: Ignore was I in the word panel and X in Sort). Every button that
 * names a key for an action of the map takes it from action-keys.ts, so the word panel, Sort and Practice cannot drift
 * apart again: a key written by hand on a button, or in a hint, is caught here.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { LAYOUTS } from '../tools/keyboard/strokes.mjs';
import { ACTION_KEYS, SECOND_KEYS, arrowKeyOf, bothKeys, bothShortcuts, dataKey, isActionKey, isComposing, keyLabel, keyOf } from '../src/app/action-keys';
import { PLAIN_BUTTONS } from '../src/app/components/word-panel/own/own-look';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

// The letters (and +): Space and the arrows also turn pages and go on while reading, with no action of the map.
const KEYS = new Set<string>(Object.values(ACTION_KEYS).filter((key) => key.length === 1));

describe('action keys', () => {
  it('gives every action its own key', () => {
    const keys = [...Object.values(ACTION_KEYS), ...Object.values(SECOND_KEYS)];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('names keys the ways the buttons and handlers need them', () => {
    expect(dataKey('ignore')).toBe('i');
    expect(dataKey('notKnown')).toBe('ArrowLeft');
    expect(isActionKey('I', 'ignore') && isActionKey('i', 'ignore')).toBe(true);
    expect(isActionKey(' ', 'show')).toBe(true);
    expect(keyLabel('known')).toBe('→');
  });

  it('takes A and D for the two arrows, in either case and in any alphabet (Ane, 27 Dec)', () => {
    expect(['a', 'A', 'd', 'n', 'ArrowLeft'].map((key) => arrowKeyOf({ key }))).toEqual(['ArrowLeft', 'ArrowLeft', 'ArrowRight', 'n', 'ArrowLeft']);
    expect(arrowKeyOf({ key: 'ф', code: 'KeyA' })).toBe('ArrowLeft');
    expect(isActionKey('d', 'known') && isActionKey('ArrowRight', 'known')).toBe(true);
    expect(isActionKey('d', 'notKnown') || isActionKey('a', 'next')).toBe(false);
    expect([bothKeys('notKnown'), bothShortcuts('notKnown')]).toEqual(['← or A', 'ArrowLeft A']);
  });

  it("gives the reader's own word panel its keys as aria-keyshortcuts lists them, with only a space between two", () => {
    const keys = Object.values(PLAIN_BUTTONS).flatMap(({ key }) => key?.split(' ') ?? []);
    expect(keys).toContain(SECOND_KEYS.lists);
    expect(keys.filter((key) => !(Object.values(ACTION_KEYS) as string[]).includes(key))).toEqual([SECOND_KEYS.lists]);
  });

  it('is where every button and hint of an action takes its key from', () => {
    const handWritten: string[] = [];
    for (const file of sources('src/app')) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/(?:aria-keyshortcuts|data-key)="([^"]+)"/g)) {
        if (KEYS.has(match[1]!.toUpperCase())) handWritten.push(`${file}: ${match[0]}`);
      }
      for (const match of text.matchAll(/<(?:kbd|Key)>([^<{]+)<\/(?:kbd|Key)>/g)) {
        if (KEYS.has(match[1]!.trim())) handWritten.push(`${file}: ${match[0]}`);
      }
    }
    expect(handWritten).toEqual([]);
  });
});

describe('a letter typed on a keyboard of another alphabet (red team 21 Dec, L5)', () => {
  it('stands for the Latin letter on the same key', () => {
    expect(keyOf({ key: 'т', code: 'KeyN' })).toBe('n');
    expect(keyOf({ key: 'з', code: 'KeyP' })).toBe('p');
    expect(keyOf({ key: 'ı', code: 'KeyI' })).toBe('i');
    expect(keyOf({ key: 'Т', code: 'KeyN' })).toBe('N');
    expect(isActionKey(keyOf({ key: 'т', code: 'KeyN' }), 'next')).toBe(true);
  });

  it('keeps a Latin layout as typed, and keys that are not letters', () => {
    expect(keyOf({ key: 'a', code: 'KeyQ' })).toBe('a');
    expect(keyOf({ key: 'ArrowRight', code: 'ArrowRight' })).toBe('ArrowRight');
    expect(keyOf({ key: '1', code: 'Digit1' })).toBe('1');
    expect(keyOf({ key: 'т' })).toBe('т');
  });

  it('also when it is a vowel sign, or the sign that a Hebrew keyboard has in place of W (27 Dec)', () => {
    expect(keyOf({ key: 'ื', code: 'KeyN' })).toBe('n');
    expect(keyOf({ key: 'ू', code: 'KeyT' })).toBe('t');
    expect(keyOf({ key: "'", code: 'KeyW' })).toBe('w');
    expect(keyOf({ key: "'", code: 'Quote' })).toBe("'");
  });

  it('leaves every key of a Latin layout as it is typed, in all the countries we have layouts for', () => {
    const otherAlphabets = ['ru', 'ua', 'gr', 'ara', 'il', 'th', 'in', 'kana'];
    // Turkish has ı on the key of I, and ı has stood for I since 21 Dec.
    const isLatinAsTyped = (typed: string) => typed.length === 1 && !'ı'.includes(typed);
    for (const [id, { keys }] of Object.entries(LAYOUTS as Record<string, { keys: Record<string, string[]> }>)) {
      if (otherAlphabets.includes(id)) continue;
      for (const [code, typed] of Object.entries(keys)) {
        for (const key of typed.filter(isLatinAsTyped)) expect(`${id} ${code} ${keyOf({ key, code })}`).toBe(`${id} ${code} ${key}`);
      }
    }
  });

  it("names a key of an input method's typing Process, which no shortcut uses (red team 21 Dec)", () => {
    expect(keyOf({ key: 'Enter', isComposing: true })).toBe('Process');
    expect(keyOf({ key: 'ArrowDown', keyCode: 229 })).toBe('Process');
    expect(isComposing({ key: 'n', isComposing: false, keyCode: 78 } as KeyboardEvent)).toBe(false);
  });
});
