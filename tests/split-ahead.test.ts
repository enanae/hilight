// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { analyserBookText } from '../src/text/analysers/index';
import { KeptSplits, type SplitShelf } from '../src/text/analysers/kept-splits';
import { kiwiTokens, type KiwiMorpheme } from '../src/text/analysers/korean-kiwi';
import { KoreanNames } from '../src/text/analysers/korean-names';
import { PreparedAnalyser, readyForBook, SleepingWorker, type PreparedOptions } from '../src/text/analysers/prepared';
import { isSplitWhole, splitAhead, type BookSplitter } from '../src/text/analysers/split-ahead';

const SHARES = { downloaded: 0.5, started: 0.6 };
/** Longer than one kept part, with a name (템바) that only Kiwi's guesses about the whole book show. */
const BOOK = Array.from({ length: 2_300 }, (_, i) => `${i} 템바는 책${i}를 읽었다`);

function memoryShelf(): SplitShelf {
  const stored = new Map<string, string>();
  return {
    read: async (key) => stored.get(key) ?? null,
    write: async (key, value) => void stored.set(key, value),
    keys: async () => [...stored.keys()],
    remove: async (key) => void stored.delete(key),
  };
}

/** A stand-in for Kiwi: each word between spaces is one noun it does not know, or a noun and its particle. */
function morphemes(text: string): KiwiMorpheme[] {
  return [...text.matchAll(/\S+/g)].flatMap((match): KiwiMorpheme[] => {
    const [word] = match;
    if (!/[는를]$/.test(word)) return [{ str: word, tag: 'NNG', position: match.index, length: word.length }];
    const noun = word.slice(0, -1);
    return [
      { str: noun, tag: noun === '템바' ? 'NNP' : 'NNG', position: match.index, length: noun.length, ...(noun === '템바' && { unknown: true as const }) },
      { str: word.at(-1)!, tag: 'JX', position: match.index + noun.length, length: 1 },
    ];
  });
}

/** One visit's pack over the device's shelf; `stopAfter` texts, the worker fails, as when the page is closed. */
function visit(shelf: SplitShelf, stopAfter = Infinity) {
  const asked: string[] = [];
  const names = new KoreanNames();
  const options: PreparedOptions<KiwiMorpheme> = { name: 'test', version: 'test-1', tokens: (text, pieces) => kiwiTokens(text, pieces, names), segments: () => [], book: names };
  const worker = new SleepingWorker<KiwiMorpheme>(async () => ({
    worker: { terminate: () => {} } as unknown as Worker,
    backend: {
      analyse: async (texts) => {
        if (asked.length + texts.length > stopAfter) throw new Error('closed');
        asked.push(...texts);
        return texts.map(morphemes);
      },
    },
  }));
  const kept = new KeptSplits<KiwiMorpheme>('ko', 'test-1', shelf);
  return { asked, options, splitter: { worker, kept, options, shares: SHARES } satisfies BookSplitter<KiwiMorpheme> };
}

/** The app's own opening of the book; its words, and what it asked the pack for. */
async function open(shelf: SplitShelf) {
  const { asked, options, splitter } = visit(shelf);
  analyserBookText.blocks = async () => BOOK;
  const analyser = new PreparedAnalyser(splitter.worker, () => {}, options);
  const loaded = await readyForBook(analyser, splitter.worker, splitter.kept, SHARES, () => {});
  await analyser.prepareDictionaryForms();
  const words = BOOK.map((text) => analyser.tokenize(text));
  loaded.release();
  return { asked, words };
}

describe('splitting a very long book before the app opens it', () => {
  it('leaves the book alone when another tab split it all while this one was put away', async () => {
    const shelf = memoryShelf();
    const first = visit(shelf);
    const { worker } = first.splitter;
    // Put away in the middle; by the time the page is seen again, the reader has had the book split in another tab.
    const analyse = worker.analyse.bind(worker);
    let batches = 0;
    worker.analyse = async (texts) => {
      if (++batches === 3) {
        await splitAhead(visit(shelf).splitter, BOOK, [], () => {});
        worker.timesPutAway++;
      }
      return analyse(texts);
    };
    await splitAhead(first.splitter, BOOK, [], () => {});
    expect(batches).toBe(3);
    const opened = await open(shelf);
    expect(opened.asked).toEqual([]);
    expect(opened.words).toEqual((await open(memoryShelf())).words);
  });

  it('gives the app the same words as splitting it as it opens, and nothing left to ask the pack', async () => {
    const asBefore = await open(memoryShelf());
    const shelf = memoryShelf();
    const { splitter } = visit(shelf);
    expect(await isSplitWhole(splitter.kept as KeptSplits<unknown>, BOOK)).toBe(false);
    await splitAhead(splitter, BOOK, [], () => {});
    expect(await isSplitWhole(splitter.kept as KeptSplits<unknown>, BOOK)).toBe(true);
    const opened = await open(shelf);
    expect(opened.asked).toEqual([]);
    expect(opened.words).toEqual(asBefore.words);
    expect(opened.words[0]!.find((token) => token.isName)?.lemma).toBe('템바');
  });

  it('goes on after the page is closed from the last part it kept, with the same words', async () => {
    const shelf = memoryShelf();
    await expect(splitAhead(visit(shelf, 1_500).splitter, BOOK, [], () => {})).rejects.toThrow('closed');
    const second = visit(shelf);
    await splitAhead(second.splitter, BOOK, [], () => {});
    expect(second.asked.filter((text) => BOOK.includes(text)).length).toBe(BOOK.length - 1_000);
    expect((await open(shelf)).words).toEqual((await open(memoryShelf())).words);
  });

  it('splits the saved words too, so that the app can move them without the pack', async () => {
    const shelf = memoryShelf();
    await splitAhead(visit(shelf).splitter, BOOK, ['나무를'], () => {});
    const { asked, options, splitter } = visit(shelf);
    analyserBookText.blocks = async () => BOOK;
    const analyser = new PreparedAnalyser(splitter.worker, () => {}, options);
    const loaded = await readyForBook(analyser, splitter.worker, splitter.kept, SHARES, () => {});
    await loaded.prepareWords?.(['나무를']);
    expect(asked).toEqual([]);
    loaded.release();
  });

  it('stops when the reader leaves the book, keeps what was split, and goes on from there', async () => {
    const shelf = memoryShelf();
    const first = visit(shelf);
    await splitAhead(first.splitter, BOOK, [], () => {}, () => first.asked.length >= 1_200);
    expect(first.asked.length).toBe(1_200);
    expect(first.splitter.worker.running).toBe(false);
    const second = visit(shelf);
    await splitAhead(second.splitter, BOOK, [], () => {});
    expect(second.asked.filter((text) => BOOK.includes(text)).length).toBe(BOOK.length - 1_200);
    expect((await open(shelf)).words).toEqual((await open(memoryShelf())).words);
  });

  it('knows a whole book when words looked up since were kept after it', async () => {
    const shelf = memoryShelf();
    await splitAhead(visit(shelf).splitter, BOOK, [], () => {});
    const { splitter } = visit(shelf);
    await (await splitter.kept.openInParts(BOOK))!.add({ texts: ['나무를'], pieces: [morphemes('나무를')], forms: true });
    expect(await isSplitWhole(splitter.kept as KeptSplits<unknown>, BOOK)).toBe(true);
  });
});
