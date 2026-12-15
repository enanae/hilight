import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyCorrections, setCorrections, type Corrections } from '../src/text/corrections';
import { normalizeWord, setAnalyser, tokenize, wordsOf, type Token } from '../src/text/tokenizer';

const none: Corrections = { joins: [], splits: [], forms: [], names: [] };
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

  it('makes a grammar word an ordinary word when the reader gives it a form or joins it into another word', () => {
    const particle: Token[] = [
      { text: 'ice', isWord: true, isGrammar: true },
      { text: ' ', isWord: false },
      { text: 'cream', isWord: true, isGrammar: true },
    ];
    const formed = applyCorrections(particle, corrections({ forms: [{ printed: 'ice', form: 'icy' }] }), normalize);
    expect(formed[0]).toEqual({ text: 'ice', isWord: true, lemma: 'icy' });
    expect(formed[2]?.isGrammar).toBe(true);
    const joined = applyCorrections(particle, corrections({ joins: ['ice cream'] }), normalize);
    expect(joined).toEqual([{ text: 'ice cream', isWord: true, lemma: 'ice cream' }]);
  });

  it('gives a word a form only between the two words it was given there (story FX4), before its form for everywhere', () => {
    const sentence = (text: string): Token[] =>
      text.split(/( )/).map((part) => ({ text: part, isWord: part !== ' ' }));
    const only = corrections({ forms: [{ printed: 'was', form: 'be', at: ['it', 'here'] }, { printed: 'was', form: 'wash' }] });
    const lemmas = (tokens: Token[]) => tokens.filter((t) => t.isWord).map((t) => t.lemma ?? null);
    expect(lemmas(applyCorrections(sentence('It was here'), only, normalize))).toEqual([null, 'be', null]);
    expect(lemmas(applyCorrections(sentence('It was there'), only, normalize))).toEqual([null, 'wash', null]);
    const placedOnly = corrections({ forms: [{ printed: 'was', form: 'be', at: ['', 'here'] }] });
    expect(lemmas(applyCorrections(sentence('was here'), placedOnly, normalize))).toEqual(['be', null]);
    expect(lemmas(applyCorrections(sentence('It was here'), placedOnly, normalize))).toEqual([null, null, null]);
  });

  it('does not join a run that ends in a gap', () => {
    const result = applyCorrections([...tokens, { text: '.', isWord: false }], corrections({ joins: ['cream.'] }), normalize);
    expect(words(result)).toEqual(['ice', 'cream']);
  });
});

describe('names', () => {
  const normalize = (text: string) => normalizeWord(text, 'en');
  const names = (tokens: Token[]) => tokens.filter((t) => t.isName).map((t) => t.text);

  it('marks a word whose normalised printed form is a name, whatever its case', () => {
    const tokens: Token[] = [
      { text: 'Albus', isWord: true },
      { text: ' ', isWord: false },
      { text: 'ALBUS', isWord: true },
      { text: ' ', isWord: false },
      { text: 'said', isWord: true },
    ];
    const result = applyCorrections(tokens, corrections({ names: ['albus'] }), normalize);
    expect(names(result)).toEqual(['Albus', 'ALBUS']);
    expect(texts(result)).toBe('Albus ALBUS said');
    expect(result[4]).toBe(tokens[4]);
  });

  it("marks a word by the analyser's dictionary form, and by its printed form when the form is another word", () => {
    const ko = (text: string) => normalizeWord(text, 'ko');
    const tokens: Token[] = [
      { text: '해리는', isWord: true, lemma: '해리' },
      { text: ' ', isWord: false },
      { text: '해리가', isWord: true, lemma: '해리' },
      { text: ' ', isWord: false },
      { text: '서연', isWord: true, lemma: '서다' },
      { text: ' ', isWord: false },
      { text: '섰다', isWord: true, lemma: '서다' },
    ];
    const result = applyCorrections(tokens, corrections({ names: ['해리', '서연'] }), ko);
    expect(names(result)).toEqual(['해리는', '해리가', '서연']);
    // The rest of the token is kept.
    expect(result[0]).toEqual({ text: '해리는', isWord: true, lemma: '해리', isName: true });
  });

  it('marks a name the reader joined, after the join', () => {
    setAnalyser('zh', characterAnalyser);
    setCorrections('zh', corrections({ joins: ['骆闻舟'], names: ['骆闻舟'] }));
    const result = tokenize('骆闻舟说', 'zh');
    expect(result[0]).toEqual({ text: '骆闻舟', isWord: true, lemma: '骆闻舟', isName: true });
    expect(result[1]?.isName).toBeUndefined();
  });

  it('marks a marked name with a short ending on it (Dursleyn, Dursleys, Dursley\'ler), and not a longer word', () => {
    const tokens: Token[] = ['Dursleyn', ' ', 'Dursleys', ' ', "Dursley'ler", ' ', 'Dursleyfamilien', ' ', 'Albusn', ' ', 'dursleys'].map((text) => ({ text, isWord: text !== ' ' }));
    const result = applyCorrections(tokens, corrections({ names: ['Dursley', 'albus'] }), normalize);
    expect(names(result)).toEqual(['Dursleyn', 'Dursleys', "Dursley'ler", 'Albusn']);
  });

  it('returns the same array when no name applies', () => {
    const tokens: Token[] = [{ text: 'Albus', isWord: true }];
    expect(applyCorrections(tokens, corrections({ names: ['dedalus'] }), normalize)).toBe(tokens);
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
      zh: { joins: ['骆闻舟'], splits: [], forms: [], names: [] },
      en: { joins: [], splits: [], forms: [{ printed: 'went', form: 'go' }], names: [] },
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
    expect(wordSplitting.value).toEqual({ count: count + 2, language: 'zh', texts: ['骆闻', '骆闻舟'] });
    expect(toasts.value.at(-1)?.message).toBe('骆闻舟 is now one word');
    expect(JSON.parse(localStorage.getItem('hilight-corrections')!)).toEqual({ zh: { joins: ['骆闻舟'], splits: [], forms: [], names: [] } });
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
    expect(toasts.value.at(-1)?.message).toBe('대학생이: split into 대학생 + 이');
    await toasts.value.find((t) => t.kind === 'undo')!.undo!();
    expect(corrections.value.ko).toEqual({ joins: ['김철수'], splits: [], forms: [], names: [] });
  });

  it('keeps a form for one place apart from the form for every place, and says where (story FX4)', async () => {
    const { setDictionaryForm, describeCorrection, correctionList, corrections, toasts } = await load();
    setDictionaryForm('es', 'era', 'ser', { at: ['Letra', 'elegante'] });
    expect(toasts.value.at(-1)?.message).toBe('era: looked up as ser here');
    setDictionaryForm('es', 'era', 'época');
    expect(corrections.value.es?.forms).toEqual([
      { printed: 'era', form: 'ser', at: ['letra', 'elegante'] },
      { printed: 'era', form: 'época' },
    ]);
    expect(correctionList('es').map(describeCorrection)).toContain('era is looked up as ser in “letra era elegante”');
    // The same place again replaces the form there, and only there.
    setDictionaryForm('es', 'era', 'serie', { at: ['letra', 'elegante'] });
    expect(corrections.value.es?.forms).toEqual([
      { printed: 'era', form: 'época' },
      { printed: 'era', form: 'serie', at: ['letra', 'elegante'] },
    ]);
    // Kept across a reload.
    const reloaded = await load();
    expect(reloaded.corrections.value.es?.forms).toContainEqual({ printed: 'era', form: 'serie', at: ['letra', 'elegante'] });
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
    expect(wordSplitting.value).toEqual({ count: count + 1, language: 'en', texts: ['ice cream'] });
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
      zh: { joins: ['骆闻舟'], splits: [], forms: [], names: [] },
      ko: { joins: [], splits: [], forms: [{ printed: '팔을', form: '팔' }], names: [] },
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
    expect(toasts.value.at(-1)?.message).toBe('대학생이: split into 대학생 + 이');
  });

  it('loads corrections stored before names existed', async () => {
    localStorage.setItem('hilight-corrections', JSON.stringify({ en: { joins: ['ice cream'], splits: [], forms: [] } }));
    const { corrections } = await load();
    expect(corrections.value.en).toEqual({ joins: ['ice cream'], splits: [], forms: [], names: [] });
  });

  it('keeps a name, lists it, and undoes it from its toast', async () => {
    const { addName, correctionList, corrections, describeCorrection, toasts, tokenize: split } = await load();
    addName('en', 'Albus', 'albus');
    // Kept with its capital (story NM1): it matches Albus, not albus.
    expect(corrections.value.en?.names).toEqual(['Albus']);
    expect(toasts.value.at(-1)?.message).toBe('Albus: Ignored');
    expect(split('Albus said', 'en')[0]?.isName).toBe(true);
    expect(split('albus said', 'en')[0]?.isName).toBeUndefined();
    expect(correctionList('en').map(describeCorrection)).toEqual(['Albus is ignored']);
    expect(JSON.parse(localStorage.getItem('hilight-corrections')!)).toEqual({ en: { joins: [], splits: [], forms: [], names: ['Albus'] } });
    await toasts.value.find((t) => t.kind === 'undo')!.undo!();
    expect(corrections.value.en).toBeUndefined();
  });

  it('keeps a name with its capital apart from the same word in lower case, and keeps names stored before as they were (NM1)', async () => {
    const { addName, isName, removeName, corrections, tokenize: split } = await load();
    addName('es', 'Rosa', 'rosa');
    expect(corrections.value.es?.names).toEqual(['Rosa']);
    expect(isName('es', 'Rosa', 'rosa')).toBe(true);
    expect(isName('es', 'rosa', 'rosa')).toBe(false);
    expect(split('Rosa vio una rosa', 'es').filter((t) => t.isName).map((t) => t.text)).toEqual(['Rosa']);
    removeName('es', 'Rosa', 'rosa');
    expect(corrections.value.es).toBeUndefined();
    // A name stored before NM1, in lower case, still matches every case of the word.
    const stored = { es: { joins: [], splits: [], forms: [], names: ['marta'] } };
    localStorage.setItem('hilight-corrections', JSON.stringify(stored));
    const again = await load();
    expect(again.isName('es', 'Marta', 'marta')).toBe(true);
    expect(again.tokenize('Marta y marta', 'es').filter((t) => t.isName).map((t) => t.text)).toEqual(['Marta', 'marta']);
  });

  it('keeps a Korean name under its dictionary form when the printed word starts with it, else under the printed word', async () => {
    const { addName, removeName, nameText, corrections, toasts } = await load();
    expect(nameText('ko', '해리는', '해리')).toBe('해리');
    expect(nameText('ko', '서연', '서다')).toBe('서연');
    addName('ko', '해리는', '해리');
    expect(corrections.value.ko?.names).toEqual(['해리']);
    expect(toasts.value.at(-1)?.message).toBe('해리: Ignored');
    removeName('ko', '해리가', '해리');
    expect(corrections.value.ko).toBeUndefined();
    expect(toasts.value.at(-1)?.message).toBe('해리 is no longer ignored');
  });

  it('removes a name from the list, and the message names the word', async () => {
    const { addName, removeCorrections, corrections, toasts } = await load();
    addName('en', 'Dedalus', 'dedalus');
    removeCorrections('en', [{ kind: 'name', text: 'Dedalus' }]);
    expect(corrections.value.en).toBeUndefined();
    // Said in Settings under the list (MA4), not as a toast.
    const { placedMessage } = await import('../src/app/state');
    expect(placedMessage.value?.message).toBe('Removed word correction for Dedalus');
    expect(toasts.value.at(-1)?.message).not.toBe('Removed word correction for Dedalus');
  });

  it("removes a name from the popup's Undo with its own message", async () => {
    const { addName, removeCorrection, corrections, toasts } = await load();
    addName('en', 'Dedalus', 'dedalus');
    removeCorrection('en', { kind: 'name', text: 'Dedalus' });
    expect(corrections.value.en).toBeUndefined();
    expect(toasts.value.at(-1)?.message).toBe('Dedalus is no longer ignored');
  });

  it("keeps another tab's name when this tab makes the next correction", async () => {
    const { addName, joinWords, corrections } = await load();
    joinWords('en', 'ice cream');
    const stored = JSON.parse(localStorage.getItem('hilight-corrections')!);
    stored.en.names = ['bristol'];
    localStorage.setItem('hilight-corrections', JSON.stringify(stored));
    addName('en', 'Albus', 'albus');
    expect(corrections.value.en).toEqual({ joins: ['ice cream'], splits: [], forms: [], names: ['bristol', 'Albus'] });
  });

  it('stores a confirmed name suggestion as a join and a name in one change', async () => {
    const { joinName, joinWords, corrections, toasts } = await load();
    joinWords('zh', '骆闻');
    joinName('zh', '骆闻舟');
    expect(corrections.value.zh).toEqual({ joins: ['骆闻舟'], splits: [], forms: [], names: ['骆闻舟'] });
    // Quiet: the toast is still the join's.
    expect(toasts.value.at(-1)?.message).toBe('骆闻 is now one word');
  });

  it('removes a dictionary form set back to the printed word', async () => {
    const { setDictionaryForm, corrections, toasts } = await load();
    setDictionaryForm('ko', '팔을', '팔');
    expect(corrections.value.ko?.forms).toEqual([{ printed: '팔을', form: '팔' }]);
    expect(toasts.value.at(-1)?.message).toBe('팔을: looked up as 팔');
    setDictionaryForm('ko', '팔을', ' 팔을 ');
    expect(corrections.value.ko).toBeUndefined();
    expect(toasts.value.at(-1)?.message).toBe('팔을: not looked up as 팔');
  });
});
