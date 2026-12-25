/** @vitest-environment jsdom */
import { expect, it } from 'vitest';
import { entryFrom } from '../src/dictionary/wiktionary';

const texts = (definition: string) => entryFrom([{ partOfSpeech: 'Noun', definitions: [definition] }], 'värme', undefined, 'sv')?.definitions.map((d) => d.text);
const gender = '<span class="gender"><abbr title="common gender">c</abbr></span>';

it('leaves out the gender printed after a sense ("heat, warmth c": "What is the c?", interviews of 24 Dec 2026)', () => {
  expect(texts(`<a>heat</a>, <a>warmth</a> (high temperature) ${gender}`)).toEqual(['heat, warmth (high temperature)']);
  expect(texts(`warmth ${gender} of feeling`)).toEqual(['warmth c of feeling']);
});
