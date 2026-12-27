import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Phonemizer, soundNumbers } from '../src/voice/piper';
import { readStressList, withStress } from '../src/voice/stress';

const program = (name: string): ArrayBuffer => new Uint8Array(readFileSync(`node_modules/@diffusionstudio/piper-wasm/build/${name}`)).buffer;
const ukrainian = readStressList(readFileSync('scripts/voice-stress/uk.txt', 'utf8'));

let espeak: Phonemizer;
beforeAll(async () => {
  espeak = await Phonemizer.create({ wasm: program('piper_phonemize.wasm'), data: program('piper_phonemize.data') });
});

const said = async (text: string) => withStress(text, (await espeak.phonemes(text, 'uk')).phonemes, ukrainian).join('');

describe('the stress of Ukrainian words in the Piper voice', () => {
  it('is where the dictionary has it, not where espeak-ng guesses', async () => {
    expect((await espeak.phonemes('таке', 'uk')).phonemes.join('')).toBe('t̪ˈakɛ');
    expect(await said('таке')).toBe('t̪akˈɛ');
  });

  it('is set in each word of a sentence, with its commas and quotation marks', async () => {
    const words = (await said('«Таке життя», думаю собі.')).split(' ');
    expect(words.map((word) => word.replace(/[^aɑɛeɪiɨoɔu\u02c8]/gu, ''))).toEqual(['aˈɛ', 'ɪˈa', 'ˈuau', 'oˈi']);
  });

  it('follows a stress mark in the text, and leaves a word on no list as it was', () => {
    const sounds = [...'zˈamok'];
    expect(withStress('замо́к', sounds, new Map()).join('')).toBe('zamˈok');
    expect(withStress('замок', sounds, new Map())).toEqual(sounds);
  });

  it('is the same for a word printed with a capital, also Й and Ї (Його, Їхати)', () => {
    const list = new Map([['його', 1], ['їхати', 0]]);
    expect(withStress('Його', [...'jˈoɦo'], list).join('')).toBe('joɦˈo');
    expect(withStress('Їхати', [...'jixˈatɪ'], list).join('')).toBe('jˈixatɪ');
  });

  it('is left alone when the words said are not the words printed, such as a number read out', () => {
    const sounds = [...'dva kˈotɪ'];
    expect(withStress('2 коти', sounds, new Map([['коти', 1]]))).toEqual(sounds);
  });
});

describe('sounds as numbers', () => {
  it('has a pause after each sound, and leaves out a sound the voice does not know', () => {
    expect(soundNumbers(['a', '̪', 'b'], { '^': [1], _: [0], $: [2], a: [14], b: [15] })).toEqual([1, 0, 14, 0, 15, 0, 2]);
  });

  it('is what espeak-ng itself gives for a voice that knows every sound', async () => {
    const { phonemes, phoneme_ids } = await espeak.phonemes('Привіт, моя сестра.', 'uk');
    const numbers = Object.fromEntries([['^', [1]], ['_', [0]], ['$', [2]], ...phonemes.map((sound, i) => [sound, [phoneme_ids[2 + 2 * i]!]])]);
    expect(soundNumbers(phonemes, numbers)).toEqual(phoneme_ids);
  });
});

describe('the program that turns text into sounds', () => {
  it('goes on past the 141 words after which it used to fail, with the same answer each time', async () => {
    const first = (await espeak.phonemes('libro', 'es')).phoneme_ids;
    for (let i = 0; i < 300; i++) expect((await espeak.phonemes('libro', 'es')).phoneme_ids).toEqual(first);
  }, 30_000);

  it('goes on past 28 long paragraphs', async () => {
    const paragraph = Array(120).fill('libro').join(' ');
    for (let i = 0; i < 60; i++) await espeak.phonemes(paragraph, 'es');
  }, 30_000);
});
