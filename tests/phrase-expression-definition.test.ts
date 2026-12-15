// @vitest-environment node
// A saved phrase that is a fixed expression in one of its forms gets the expression's definition (Norwegian sprint
// N6, 12 Dec): "gikk seg vill" is "gå seg vill", get lost. Wiktionary has no entry for it; the list on the device does.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetPhraseLookups, lookUpPhrase } from '../src/phrases/dictionary';

beforeEach(() => {
  forgetPhraseLookups();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({}), { status: 404 })));
});

describe("a phrase's definition from the expressions list", () => {
  it('is found for a phrase that is a whole expression in another form, headed by the expression', async () => {
    const found = await lookUpPhrase('nb', 'gikk seg vill', ['gå', 'seg', 'vill']);
    expect(found).toMatchObject({ kind: 'found', definition: { from: 'dictionary', head: 'gå seg vill' } });
  });

  it('is not found for a phrase only part of which is an expression', async () => {
    const found = await lookUpPhrase('nb', 'gikk seg vill i skogen', ['gå', 'seg', 'vill', 'i', 'skog']);
    expect(found.kind).toBe('missing');
  });
});
