import { beforeEach, expect, it, vi } from 'vitest';
import { peekAnswer } from '../src/dictionary/cached-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

beforeEach(() => {
  forgetRemembered();
  forgetMisses();
});

it('remembers that the dictionary has nothing for a word, so that its panel is whole from the first picture', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
  expect(peekAnswer('es', 'xyzzy')).toBeNull();
  expect(await lookupWord('es', 'xyzzy')).toMatchObject({ ok: false, reason: 'not-found' });
  expect(peekAnswer('es', 'xyzzy')).toEqual({ ok: false, reason: 'not-found' });
});

it('does not take a dictionary that could not be reached for one that has nothing', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
  expect(await lookupWord('es', 'xyzzy')).toMatchObject({ ok: false });
  expect(peekAnswer('es', 'xyzzy')).toBeNull();
});
