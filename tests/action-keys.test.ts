/**
 * One key for one action, everywhere (Ane, 17 Dec 2026: Ignore was I in the word panel and X in Sort). Every button that
 * names a key for an action of the map takes it from action-keys.ts, so the word panel, Sort and Practice cannot drift
 * apart again: a key written by hand on a button, or in a hint, is caught here.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTION_KEYS, dataKey, isActionKey, isComposing, keyLabel, keyOf } from '../src/app/action-keys';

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
    const keys = Object.values(ACTION_KEYS);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('names keys the ways the buttons and handlers need them', () => {
    expect(dataKey('ignore')).toBe('i');
    expect(dataKey('notKnown')).toBe('ArrowLeft');
    expect(isActionKey('I', 'ignore') && isActionKey('i', 'ignore')).toBe(true);
    expect(isActionKey(' ', 'show')).toBe(true);
    expect(keyLabel('known')).toBe('→');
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

  it("names a key of an input method's typing Process, which no shortcut uses (red team 21 Dec)", () => {
    expect(keyOf({ key: 'Enter', isComposing: true })).toBe('Process');
    expect(keyOf({ key: 'ArrowDown', keyCode: 229 })).toBe('Process');
    expect(isComposing({ key: 'n', isComposing: false, keyCode: 78 } as KeyboardEvent)).toBe(false);
  });
});
