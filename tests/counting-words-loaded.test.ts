// @vitest-environment node
// Fetching the lists of counting words (src/vocab/counting-words.ts): 本 counts books, 只 counts animals.
import { gzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const FILE = '本\t書|书\tbook\t雜誌|杂志\tmagazine\n隻|只\t貓|猫\tcat\n';
const answer = (text = FILE) => async () => new Response(new Uint8Array(gzipSync(text)));

/** A fresh copy of the file, with nothing fetched yet. */
async function fresh() {
  vi.resetModules();
  return import('../src/vocab/counting-words');
}

let lists: Awaited<ReturnType<typeof fresh>>;
beforeEach(async () => {
  lists = await fresh();
});

describe('the lists of counting words', () => {
  it("are fetched once for a language, from the language's own file", async () => {
    const fetchFile = vi.fn(answer());
    const [first, second] = await Promise.all([lists.loadCountingWords('zh', fetchFile), lists.loadCountingWords('zh-Hant', fetchFile)]);
    expect(fetchFile).toHaveBeenCalledTimes(1);
    expect(fetchFile).toHaveBeenCalledWith(expect.stringMatching(/counting\/zh\.txt\.gz$/));
    expect(second).toBe(first);
    expect(lists.countedNouns(first!, '只', 'zh').map((noun) => noun.gloss)).toEqual(['cat']);
    expect(lists.countedNouns(first!, '猫', 'zh')).toEqual([]);
  });

  it('are not asked for in a language that has none', async () => {
    const fetchFile = vi.fn(answer());
    expect(lists.hasCountingWords('es')).toBe(false);
    expect(await lists.loadCountingWords('es', fetchFile)).toBeNull();
    expect(fetchFile).not.toHaveBeenCalled();
  });

  it('are asked for again after they could not be fetched, or were not found', async () => {
    expect(await lists.loadCountingWords('zh', () => Promise.reject(new TypeError('Failed to fetch')))).toBeNull();
    expect(await lists.loadCountingWords('zh', async () => new Response('', { status: 404 }))).toBeNull();
    expect(await lists.loadCountingWords('zh', answer())).not.toBeNull();
  });
});
