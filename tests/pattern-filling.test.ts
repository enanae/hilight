import { describe, expect, it } from 'vitest';
import { asFilling, fillDefinition, unfilledDefinition } from '../src/phrases/pattern-filling';

describe('fillDefinition', () => {
  it('fills the first sense with as many places as gaps, and keeps the rest for under it', () => {
    expect(fillDefinition('while …, taking the chance when …', ['the hippo comes out of the water to eat grass'])).toEqual({
      parts: [{ text: 'while ' }, { gap: 'the hippo comes out of the water to eat grass' }],
      rest: 'taking the chance when …',
    });
  });

  it('fills two gaps in order', () => {
    expect(fillDefinition('not only … but also …', ['cheap', 'good'])?.parts).toEqual([
      { text: 'not only ' },
      { gap: 'cheap' },
      { text: ' but also ' },
      { gap: 'good' },
    ]);
  });

  it('takes a doing word in brackets as a place', () => {
    expect(fillDefinition('(do) again', ['lose'])?.parts).toEqual([{ gap: 'lose' }, { text: ' again' }]);
    expect(fillDefinition('have just (done)', ['arrived'])?.parts).toEqual([{ text: 'have just ' }, { gap: 'arrived' }]);
  });

  it('puts one gap after a sense that has no place', () => {
    expect(fillDefinition('must, have to', ['go'])).toEqual({ parts: [{ text: 'must ' }, { gap: 'go' }], rest: 'have to' });
  });

  it('puts no gap after a sense that is a note in brackets (了, ei + verb)', () => {
    expect(fillDefinition('(the action is done: did, has done)', ['eat'])).toBeNull();
    expect(fillDefinition('(turns the sentence into a yes-or-no question)', ['go'])).toBeNull();
    expect(fillDefinition('do it (an order, as from a parent or teacher)', ['eat'])).toBeNull();
    expect(fillDefinition("not (ei takes the person's ending, and the verb after it drops its own: en tiedä, I don't know)", ['know'])).toBeNull();
    expect(fillDefinition('I wonder (if) …', ['it rains'])?.parts).toEqual([{ text: 'I wonder (if) ' }, { gap: 'it rains' }]);
    expect(fillDefinition('look (like), seem', ['a dog'])?.parts).toEqual([{ text: 'look (like) ' }, { gap: 'a dog' }]);
  });

  it('gives nothing when the gaps do not fit, or one is empty', () => {
    expect(fillDefinition('as soon as, no sooner … than', ['look', 'understand'])).toBeNull();
    expect(fillDefinition('while …', [''])).toBeNull();
    expect(fillDefinition('while …', [])).toBeNull();
  });

  it('does not split inside brackets', () => {
    expect(fillDefinition('be (doing), be about to', ['reading'])).toEqual({ parts: [{ text: 'be ' }, { gap: 'reading' }], rest: 'be about to' });
  });
});

describe('asFilling', () => {
  it('takes the first sense without a leading "to"', () => {
    expect(asFilling('to keep, to maintain')).toBe('keep');
    expect(asFilling('grass')).toBe('grass');
  });
});

describe('a word\'s definition takes the form its place asks for (17 Dec: "have just arrive")', () => {
  it('fills (done), (doing), (did) and (does) with the right English form', async () => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    const text = (definition: string, filling: string) => fillDefinition(definition, [filling], [true])!.parts.map((p) => ('gap' in p ? p.gap : p.text)).join('');
    expect(text('have just (done)', 'arrive')).toBe('have just arrived');
    expect(text('have just (done)', 'eat')).toBe('have just eaten');
    expect(text('stop (doing)', 'run')).toBe('stop running');
    expect(text('keep (doing)', 'try')).toBe('keep trying');
    expect(text('(did) again', 'stop')).toBe('stopped again');
    expect(text('(does) again', 'go out')).toBe('goes out again');
    expect(text('(do) again', 'arrive')).toBe('arrive again');
  });
  it('leaves words of the sentence\'s translation as they are', async () => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    const parts = fillDefinition('have just (done)', ['arrived'], [false])!.parts;
    expect(parts.map((p) => ('gap' in p ? p.gap : p.text)).join('')).toBe('have just arrived');
  });
});

describe('a definition that cannot be filled in shows one sense, the others on the short line (17 Dec: 的 was "a bit chaotic")', () => {
  it('parts the senses at a semicolon, keeping the commas of a sense and its examples together', () => {
    expect(unfilledDefinition('describes what comes after: 我的腳 my foot, 該死的河馬 the damned hippo; in older books, before a verb, it works like 地')).toEqual({
      parts: [{ text: 'describes what comes after: 我的腳 my foot, 該死的河馬 the damned hippo' }],
      rest: 'in older books, before a verb, it works like 地',
    });
  });

  it('keeps a definition of one sense whole, commas and all', () => {
    expect(unfilledDefinition('as soon as, no sooner … than')).toEqual({ parts: [{ text: 'as soon as, no sooner … than' }], rest: '' });
  });
});

describe('a gap filled from the sentence translation reads as part of the definition (Ane, 18 Dec: "gives Who to to eat")', () => {
  const text = async (definition: string, filling: string) => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    return fillDefinition(definition, [filling], [false])!.parts.map((p) => ('gap' in p ? p.gap : p.text)).join('');
  };
  it('drops a word at the edge of the filling that the definition already says', async () => {
    expect(await text('to …, for … to hear: 念給他聽 read to him', 'who to')).toBe('to whom');
    expect(await text('to …', 'he')).toBe('to him');
    expect(await text('while …', 'he')).toBe('while he');
    expect(await text('gives … (something) to eat', 'to him')).toBe('gives him (something) to eat');
  });
  it('never drops the whole filling, nor words inside it', async () => {
    expect(await text('to …', 'to')).toBe('to to');
    expect(await text('while …', 'the hippo comes out of the water to eat grass')).toBe('while the hippo comes out of the water to eat grass');
  });
  it('takes away a capital that only came from standing first in the sentence, and keeps a name', async () => {
    const { inDefinition } = await import('../src/phrases/pattern-filling');
    expect(inDefinition('Who to', 'Who can I read to?')).toBe('who to');
    expect(inDefinition('Mary', 'Mary can read to me.')).toBe('Mary');
    expect(inDefinition('I', 'I can read.')).toBe('I');
    expect(inDefinition('The hippo', 'When the hippo came')).toBe('The hippo');
  });
});

describe('a pattern that is mostly the words it is built around (Ane, 18 Dec: 把 led with "(puts what is acted on before the verb)")', () => {
  it('leads with what the words mean in this sentence, the note under them', async () => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    expect(fillDefinition('…; puts what is acted on before the verb', ['took the cow away'], [false])).toEqual({
      parts: [{ gap: 'took the cow away' }],
      rest: 'puts what is acted on before the verb',
    });
  });
  it('shows the note alone when nothing fills it', () => {
    expect(unfilledDefinition('…; puts what is acted on before the verb')).toEqual({ parts: [{ text: 'puts what is acted on before the verb' }], rest: '' });
  });
});

describe('a sense that ends in its doing word takes the words in its place (20 Dec: "is doing go", "be onning foot")', () => {
  const text = async (definition: string, filling: string, verb: boolean) => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    return fillDefinition(definition, [filling], [verb])!.parts.map((p) => ('gap' in p ? p.gap : p.text)).join('');
  };
  it('puts a verb in the form the sense ends in', async () => {
    expect(await text('is doing, are doing; with था, was doing (वह पढ़ रहा है: he is reading)', 'go', true)).toBe('is going');
    expect(await text('was done, is done (by someone)', 'cook', true)).toBe('was cooked');
    expect(await text('has done, have done (the perfect)', 'eat', true)).toBe('has eaten');
  });
  it('puts the sentence translation\'s words in the place as they are', async () => {
    expect(await text('has done, have done (the perfect)', 'seen', false)).toBe('has seen');
  });
  it('still puts the words after a sense with no doing word at its end', async () => {
    expect(await text('must, have to', 'go', true)).toBe('must go');
  });
  it('never makes a verb form of a definition that is not a verb\'s', async () => {
    const { isVerbDefinition } = await import('../src/phrases/pattern-filling');
    expect(isVerbDefinition('on foot')).toBe(false);
    expect(isVerbDefinition('to walk, to go on foot')).toBe(true);
    expect(await text('be (doing), be about to', 'on foot', false)).toBe('be on foot');
  });
});

describe('a gap is never filled with the word itself or a dictionary note (20 Dec: "try to 飲む")', () => {
  it('takes the English after the word\'s own spellings, readings and dates', async () => {
    const { asFilling, isVerbDefinition } = await import('../src/phrases/pattern-filling');
    expect(asFilling('飲む, 呑む:[note 1] to drink, to gulp, to swallow; to eat')).toBe('drink');
    expect(isVerbDefinition('飲む, 呑む:[note 1] to drink, to gulp')).toBe(true);
    expect(asFilling('【河馬】 [from 1816] a hippopotamus')).toBe('a hippopotamus');
    expect(asFilling('【刷る】 print')).toBe('print');
  });
  it('gives nothing when no English is left, so the definition is shown without a gap', async () => {
    const { asFilling } = await import('../src/phrases/pattern-filling');
    expect(asFilling('飲む')).toBe('');
    expect(asFilling('mange')).toBe('mange');
    expect(asFilling('café, coffee')).toBe('café');
    expect(asFilling('(completed action marker)')).toBe('');
  });
});

describe('a definition that starts with "be" fills a pattern that says "be" (23 Dec: "be closeded", "be seening")', () => {
  const filled = async (pattern: string, words: string) => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    return fillDefinition(pattern, [words], [true])?.parts.map((part) => ('gap' in part ? part.gap : part.text)).join('');
  };
  it('keeps the participle as it is', async () => {
    expect(await filled('be (done), be in a state of (doing)', 'be closed')).toBe('be closed');
    expect(await filled('be (doing)', 'be seen')).toBe('be being seen');
  });
  it('still changes a verb without "be"', async () => {
    expect(await filled('be (done), be in a state of (doing)', 'close')).toBe('be closed');
    expect(await filled('be (doing)', 'see')).toBe('be seeing');
    expect(await filled('have (done)', 'be seen')).toBe('have been seen');
  });
});

describe('a definition with a note (25 Dec 2026)', () => {
  it('puts no words after a definition whose words come before it', async () => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    expect(fillDefinition('off, away (after a verb): 跳開 jump away', ['jump'], [true])).toBeNull();
  });
  it('shows a definition that only explains without the brackets around it', async () => {
    const { unfilledDefinition } = await import('../src/phrases/pattern-filling');
    expect(unfilledDefinition('(turns the sentence into a question)').parts).toEqual([{ text: 'turns the sentence into a question' }]);
  });
});

describe('a verb of the translation where its dictionary form belongs (Ane, 25 Dec 2026: "be able to planned")', () => {
  const filled = async (pattern: string, words: string) => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    return fillDefinition(pattern, [words])?.parts.map((part) => ('gap' in part ? part.gap : part.text)).join('');
  };
  it('puts it in that form', async () => {
    expect(await filled('can, be able to (do)', 'planned')).toBe('be able to plan');
    expect(await filled('can, be able to (do)', 'went home')).toBe('be able to go home');
    expect(await filled('want to', 'walked')).toBe('want to walk');
  });
  it('leaves words that are no such verb, or whose verb the spelling does not show', async () => {
    expect(await filled('want to', 'invited')).toBe('want to invited');
    expect(await filled('want to', 'the house')).toBe('want to the house');
    expect(await filled('about', 'planned')).toBe('about planned');
  });
});
