import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyCorrections, setCorrections, type Corrections } from '../src/text/corrections';
import { normalizeWord, setAnalyser, tokenize, wordsOf, type Token } from '../src/text/tokenizer';

const none: Corrections = { joins: [], splits: [], forms: [] };
const corrections = (c: Partial<Corrections>): Corrections => ({ ...none, ...c });

/** A stand-in for the Chinese analyser that makes every character a word, as it does with names it does not know. */
const characterAnalyser = {
  tokenize: (text: string): Token[] => Array.from(text, (char) => ({ text: char, isWord: /\p{L}/u.test(char), gloss: 'a gloss' })),
};

const texts = (tokens: Token[]) => tokens.map((t) => t.text).join('');
const words = (tokens: Token[]) => tokens.filter((t) => t.isWord).map((t) => t.text);

afterEach(() => {
  for (const language of ['zh', 'en', 'ko']) {
    setCorrections(language, null);
    setAnalyser(language, null);
  }
});

describe('applyCorrections', () => {
  const tokens: Token[] = [
    { text: 'ice', isWord: true },
    { text: ' ', isWord: false },
    { text: 'cream', isWord: true },
  ];
  const normalize = (text: string) => normalizeWord(text, 'en');

  it('returns the same array when there are no corrections, or none applies', () => {
    expect(applyCorrections(tokens, none, normalize)).toBe(tokens);
    expect(applyCorrections(tokens, corrections({ joins: ['hot dog'], splits: [{ text: 'icecream', parts: ['ice', 'cream'] }] }), normalize)).toBe(tokens);
  });

  it('does not join a run that ends in a gap', () => {
    const result = applyCorrections([...tokens, { text: '.', isWord: false }], corrections({ joins: ['cream.'] }), normalize);
    expect(words(result)).toEqual(['ice', 'cream']);
  });
});

describe('tokenize with corrections', () => {
  it('leaves the text alone when the language has none', () => {
    setCorrections('zh', corrections({ joins: ['骆闻舟'] }));
    expect(wordsOf('ice cream', 'en')).toEqual(['ice', 'cream']);
  });

  it('joins a name the analyser cut into characters, dropping the gloss', () => {
    setAnalyser('zh', characterAnalyser);
    setCorrections('zh', corrections({ joins: ['骆闻舟'] }));
    const result = tokenize('骆闻舟说', 'zh');
    expect(words(result)).toEqual(['骆闻舟', '说']);
    expect(result[0]).toEqual({ text: '骆闻舟', isWord: true, lemma: '骆闻舟' });
    expect(texts(result)).toBe('骆闻舟说');
  });

  it('joins the longest entry that fits', () => {
    setAnalyser('zh', characterAnalyser);
    setCorrections('zh', corrections({ joins: ['骆闻', '骆闻舟'] }));
    expect(wordsOf('他骆闻舟', 'zh')).toEqual(['他', '骆闻舟']);
    expect(wordsOf('骆闻说', 'zh')).toEqual(['骆闻', '说']);
  });

  it('joins across a space, keeping the printed case', () => {
    setCorrections('en', corrections({ joins: ['ice cream'] }));
    const result = tokenize('I like Ice cream.', 'en');
    expect(words(result)).toEqual(['I', 'like', 'Ice cream']);
    expect(wordsOf('I like Ice cream.', 'en')).toEqual(['i', 'like', 'ice cream']);
    expect(texts(result)).toBe('I like Ice cream.');
  });

  it('splits a printed word into its parts, in the printed case', () => {
    setCorrections('en', corrections({ splits: [{ text: 'icecream', parts: ['ice', 'cream'] }] }));
    const result = tokenize('Icecream!', 'en');
    expect(words(result)).toEqual(['Ice', 'cream']);
    expect(result.slice(0, 2).map((t) => t.lemma)).toEqual(['ice', 'cream']);
    expect(texts(result)).toBe('Icecream!');
  });

  it('splits before it joins, so a part can be joined with the next word', () => {
    setCorrections(
      'ko',
      corrections({ splits: [{ text: '대학생이', parts: ['대학생', '이'] }], joins: ['이 왔다'] }),
    );
    const result = tokenize('대학생이 왔다', 'ko');
    expect(words(result)).toEqual(['대학생', '이 왔다']);
    expect(texts(result)).toBe('대학생이 왔다');
  });

  it('gives a printed word the dictionary form the reader chose, keeping its reading', () => {
    setAnalyser('ko', {
      tokenize: (text) => [{ text, isWord: true, lemma: '팔다', reading: 'pal', gloss: 'to sell', parts: ['팔', '다'] }],
    });
    setCorrections('ko', corrections({ forms: [{ printed: '팔을', form: '팔' }] }));
    expect(tokenize('팔을', 'ko')).toEqual([{ text: '팔을', isWord: true, lemma: '팔', reading: 'pal' }]);
  });

  it('gives a joined word its dictionary form too', () => {
    setAnalyser('zh', characterAnalyser);
    setCorrections('zh', corrections({ joins: ['骆闻舟'], forms: [{ printed: '骆闻舟', form: '骆' }] }));
    expect(wordsOf('骆闻舟', 'zh')).toEqual(['骆']);
  });
});

describe('stored corrections', () => {
  /** The storage module as on a fresh page, with what localStorage holds now. */
  async function load() {
    vi.resetModules();
    const store = await import('../src/app/corrections');
    const state = await import('../src/app/state');
    const tokenizer = await import('../src/text/tokenizer');
    return { ...store, ...state, ...tokenizer };
  }

  beforeEach(() => localStorage.clear());

  it('tolerates garbage in storage', async () => {
    localStorage.setItem('hilight-corrections', 'not json');
    expect((await load()).corrections.value).toEqual({});
    localStorage.setItem('hilight-corrections', '[1, 2]');
    expect((await load()).corrections.value).toEqual({});
    localStorage.setItem(
      'hilight-corrections',
      JSON.stringify({
        zh: { joins: ['骆闻舟', 3, ''], splits: [{ text: 'ab', parts: ['a', 'c'] }, null], forms: 'x' },
        ko: 5,
        en: { forms: [{ printed: 'went', form: 'go' }, { printed: 'x' }] },
      }),
    );
    const { corrections, wordsOf: words } = await load();
    expect(corrections.value).toEqual({
      zh: { joins: ['骆闻舟'], splits: [], forms: [] },
      en: { joins: [], splits: [], forms: [{ printed: 'went', form: 'go' }] },
    });
    // Registered with the tokenizer at start.
    expect(words('We went', 'en')).toEqual(['we', 'go']);
  });

  it('replaces a join when the reader extends it, re-splits the text, and keeps it', async () => {
    const { joinWords, corrections, toasts, wordSplitting } = await load();
    const count = wordSplitting.value.count;
    joinWords('zh', '骆闻');
    joinWords('zh', '骆闻舟');
    expect(corrections.value.zh?.joins).toEqual(['骆闻舟']);
    expect(wordSplitting.value).toEqual({ count: count + 2, language: 'zh' });
    expect(toasts.value.at(-1)?.message).toBe('骆闻舟 is now one word');
    expect(JSON.parse(localStorage.getItem('hilight-corrections')!)).toEqual({ zh: { joins: ['骆闻舟'], splits: [], forms: [] } });
    expect((await load()).corrections.value.zh?.joins).toEqual(['骆闻舟']);
  });

  it('undoes a change from its toast', async () => {
    const { joinWords, corrections, toasts } = await load();
    joinWords('zh', '骆闻');
    joinWords('zh', '骆闻舟');
    await toasts.value.find((t) => t.kind === 'undo')!.undo!();
    expect(corrections.value.zh?.joins).toEqual(['骆闻']);
  });

  it('undoes a split without touching a name joined quietly after it', async () => {
    const { joinWords, splitWord, corrections, toasts } = await load();
    splitWord('ko', '대학생이', ['대학생', '이']);
    joinWords('ko', '김철수', { quiet: true });
    expect(toasts.value.at(-1)?.message).toBe('대학생이 is now split into 대학생 + 이');
    await toasts.value.find((t) => t.kind === 'undo')!.undo!();
    expect(corrections.value.ko).toEqual({ joins: ['김철수'], splits: [], forms: [] });
  });

  it('undo puts back what its action replaced unless the reader has corrected the same text since', async () => {
    const { setDictionaryForm, removeCorrection, corrections, toasts } = await load();
    setDictionaryForm('ko', '팔을', '팔');
    setDictionaryForm('ko', '팔을', '팔다');
    const replaceUndo = toasts.value.find((t) => t.kind === 'undo')!.undo!;
    removeCorrection('ko', { kind: 'form', printed: '팔을', form: '팔다' });
    setDictionaryForm('ko', '팔을', '팔기');
    // The form the replacement added is gone already, and 팔을 has another form now: nothing changes.
    await replaceUndo();
    expect(corrections.value.ko?.forms).toEqual([{ printed: '팔을', form: '팔기' }]);
  });

  it('follows a change another tab stored', async () => {
    const { corrections, wordSplitting, wordsOf: words } = await load();
    const count = wordSplitting.value.count;
    localStorage.setItem('hilight-corrections', JSON.stringify({ en: { joins: ['ice cream'], splits: [], forms: [] } }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'hilight-corrections', storageArea: localStorage }));
    expect(corrections.value.en?.joins).toEqual(['ice cream']);
    expect(wordSplitting.value).toEqual({ count: count + 1, language: 'en' });
    expect(words('ice cream', 'en')).toEqual(['ice cream']);
  });

  it("keeps another tab's correction when this tab makes the next one", async () => {
    const { joinWords, corrections, toasts } = await load();
    joinWords('zh', '骆闻舟');
    // Another tab adds a form without this tab hearing of it yet.
    const stored = JSON.parse(localStorage.getItem('hilight-corrections')!);
    stored.ko = { joins: [], splits: [], forms: [{ printed: '팔을', form: '팔' }] };
    localStorage.setItem('hilight-corrections', JSON.stringify(stored));
    joinWords('zh', '费渡');
    expect(corrections.value.ko?.forms).toEqual([{ printed: '팔을', form: '팔' }]);
    expect(JSON.parse(localStorage.getItem('hilight-corrections')!).ko.forms).toEqual([{ printed: '팔을', form: '팔' }]);
    await toasts.value.find((t) => t.kind === 'undo')!.undo!();
    expect(corrections.value).toEqual({
      zh: { joins: ['骆闻舟'], splits: [], forms: [] },
      ko: { joins: [], splits: [], forms: [{ printed: '팔을', form: '팔' }] },
    });
  });

  it('removes a join when the reader splits it', async () => {
    const { joinWords, splitWord, corrections, toasts } = await load();
    joinWords('zh', '骆闻舟');
    splitWord('zh', '骆闻舟', ['骆闻', '舟']);
    expect(corrections.value.zh).toBeUndefined();
    expect(toasts.value.at(-1)?.message).toBe('骆闻舟 is no longer one word');
  });

  it('keeps a split only when its parts make the word', async () => {
    const { splitWord, corrections, toasts } = await load();
    splitWord('ko', '대학생이', ['대학', '이']);
    expect(corrections.value.ko).toBeUndefined();
    splitWord('ko', '대학생이', ['대학생', '이']);
    expect(corrections.value.ko?.splits).toEqual([{ text: '대학생이', parts: ['대학생', '이'] }]);
    expect(toasts.value.at(-1)?.message).toBe('대학생이 is now split into 대학생 + 이');
  });

  it('removes a dictionary form set back to the printed word', async () => {
    const { setDictionaryForm, corrections, toasts } = await load();
    setDictionaryForm('ko', '팔을', '팔');
    expect(corrections.value.ko?.forms).toEqual([{ printed: '팔을', form: '팔' }]);
    expect(toasts.value.at(-1)?.message).toBe('팔을 is now looked up as 팔');
    setDictionaryForm('ko', '팔을', ' 팔을 ');
    expect(corrections.value.ko).toBeUndefined();
    expect(toasts.value.at(-1)?.message).toBe('팔을 is no longer looked up as 팔');
  });
});
