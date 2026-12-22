// @vitest-environment node
import { effect } from '@preact/signals';
import { describe, expect, it, vi } from 'vitest';
import { wordLists } from '../src/text/word-lists';
import { watchedWordLists } from '../src/text/watched-word-lists';

const text = (value: string) => vi.fn(async () => value);
const offline = () => Promise.reject(new TypeError('Failed to fetch'));

describe('a word list kept as one file per language', () => {
  it('knows its languages by the files’ names, and reads a language of several files in the order given', async () => {
    const list = wordLists({ './w/words-da.txt': text('da'), './w/words-ko.txt': text('ko'), './w/words-ko-own.txt': text('own') }, (t) => t, { ko: ['words-ko-own', 'words-ko'] });
    expect(['da', 'da-DK', 'ko', 'es'].map(list.has)).toEqual([true, true, true, false]);
    expect(await list.load('da-DK')).toBe('da');
    expect(await list.load('ko')).toBe('own\nko');
    expect(await list.load('es')).toBeNull();
  });

  it('reads a file once, however often it is asked for', async () => {
    const read = text('da');
    const list = wordLists({ './da.txt': read }, (t) => t);
    expect(list.ask('da')).toBeNull();
    await Promise.all([list.load('da'), list.load('da')]);
    expect(list.ask('da')).toBe('da');
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('does not take a file it could not read for an empty one: the next load reads it', async () => {
    const read = vi.fn<() => Promise<string>>().mockImplementationOnce(offline).mockResolvedValue('da');
    const list = wordLists({ './da.txt': read }, (t) => t);
    expect(await list.load('da')).toBeNull();
    expect(list.settled('da')).toBe(false);
    // Asked word by word, it is not tried for each word.
    list.ask('da');
    list.ask('da');
    expect(read).toHaveBeenCalledTimes(1);
    expect(await list.load('da')).toBe('da');
    expect(list.settled('da')).toBe(true);
  });

  it('has a screen draw again when the file arrives, and stop waiting when it is out of reach', async () => {
    const list = wordLists({ './da.txt': text('da'), './sv.txt': offline }, (t) => t);
    const { watch, waiting } = watchedWordLists(list);
    const seen: (string | null)[] = [];
    const waited: boolean[] = [];
    const stops = [effect(() => void seen.push(watch('da'))), effect(() => void waited.push(waiting('sv')))];
    await Promise.all([list.load('da'), list.load('sv')]);
    stops.forEach((stop) => stop());
    expect([seen[0], seen.at(-1)]).toEqual([null, 'da']);
    expect([waited[0], waited.at(-1)]).toEqual([true, false]);
  });
});
