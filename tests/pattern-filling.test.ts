import { describe, expect, it } from 'vitest';
import { withoutLooseEnds } from '../src/phrases/gap-english';
import { asFilling, fillDefinition, inDefinition, unfilledDefinition } from '../src/phrases/pattern-filling';
import { markedRun, withoutTags } from '../src/translate/marked';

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
    const text = (definition: string, filling: string) => fillDefinition(definition, [filling], ['verb'])!.parts.map((p) => ('gap' in p ? p.gap : p.text)).join('');
    expect(text('have just (done)', 'arrive')).toBe('have just arrived');
    expect(text('have just (done)', 'eat')).toBe('have just eaten');
    expect(text('stop (doing)', 'run')).toBe('stop running');
    expect(text('keep (doing)', 'try')).toBe('keep trying');
    // Chinese 在做 read "is makeing (right now)".
    expect(text('is …ing (right now): 他在猶豫 he is hesitating', 'make')).toBe('is making (right now): 他在猶豫 he is hesitating');
    expect(text('nothing worth …ing', 'see')).toBe('nothing worth seeing');
    expect(text('(did) again', 'stop')).toBe('stopped again');
    expect(text('(does) again', 'go out')).toBe('goes out again');
    expect(text('(do) again', 'arrive')).toBe('arrive again');
  });
  it('leaves words of the sentence\'s translation that have the form already', async () => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    const parts = fillDefinition('have just (done)', ['arrived'], ['words'])!.parts;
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
    return fillDefinition(definition, [filling], ['words'])!.parts.map((p) => ('gap' in p ? p.gap : p.text)).join('');
  };
  it('drops a word at the edge of the filling that the definition already says', async () => {
    expect(await text('to …, for … to hear: 念給他聽 read to him', 'who to')).toBe('to whom');
    expect(await text('to …', 'he')).toBe('to him');
    expect(await text('while …', 'he')).toBe('while he');
    expect(await text('gives … (something) to eat', 'to him')).toBe('gives him (something) to eat');
  });
  it('never drops words inside the filling', async () => {
    expect(await text('while …', 'the hippo comes out of the water to eat grass')).toBe('while the hippo comes out of the water to eat grass');
  });
  it('takes away a capital that only came from standing first in the sentence, and keeps a name', async () => {

    expect(inDefinition('Who to', 'Who can I read to?')).toBe('who to');
    expect(inDefinition('Mary', 'Mary can read to me.')).toBe('Mary');
    expect(inDefinition('I', 'I can read.')).toBe('I');
    expect(inDefinition('The hippo', 'When the hippo came')).toBe('The hippo');
  });
});

describe('a pattern that is mostly the words it is built around (Ane, 18 Dec: 把 led with "(puts what is acted on before the verb)")', () => {
  it('leads with what the words mean in this sentence, the note under them', async () => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    expect(fillDefinition('…; puts what is acted on before the verb', ['took the cow away'], ['words'])).toEqual({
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
    return fillDefinition(definition, [filling], [verb ? 'verb' : 'words'])!.parts.map((p) => ('gap' in p ? p.gap : p.text)).join('');
  };
  it('puts a verb in the form the sense ends in', async () => {
    expect(await text('is doing, are doing; with था, was doing (वह पढ़ रहा है: he is reading)', 'go', true)).toBe('is going');
    expect(await text('was done, is done (by someone)', 'cook', true)).toBe('was cooked');
    expect(await text('has done, have done (the perfect)', 'eat', true)).toBe('has eaten');
  });
  it('puts the sentence translation\'s words in the place, a participle as it is', async () => {
    expect(await text('has done, have done (the perfect)', 'seen', false)).toBe('has seen');
  });
  it('still puts the words after a sense with no doing word at its end', async () => {
    expect(await text('must, have to', 'go', true)).toBe('must go');
  });
  it('never makes a verb form of a definition that is not a verb\'s', async () => {
    const { isVerbDefinition } = await import('../src/phrases/pattern-filling');
    expect(isVerbDefinition('on foot')).toBe(false);
    expect(isVerbDefinition('to walk, to go on foot')).toBe(true);
    expect(fillDefinition('be (doing), be about to', ['on foot'])).toBeNull();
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
    return fillDefinition(pattern, [words], ['verb'])?.parts.map((part) => ('gap' in part ? part.gap : part.text)).join('');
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
    expect(fillDefinition('off, away (after a verb): 跳開 jump away', ['jump'], ['verb'])).toBeNull();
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
  it('leaves the gap unfilled for words that are no such verb, or whose verb the spelling does not show', async () => {
    expect(await filled('want to', 'invited')).toBeUndefined();
    expect(await filled('want to', 'the house')).toBeUndefined();
    expect(await filled('about', 'planned')).toBe('about planned');
  });
});

describe('words of the translation fill a gap only where they make English (25 Dec 2026: "neither [corners not filled dirt] nor")', () => {
  /** The card's line for a gap, from the sentence's translation with the gap's words marked in it. */
  const line = (definition: string, html: string) => {
    const filled = fillDefinition(definition, [withoutLooseEnds(inDefinition(markedRun(html) ?? '', withoutTags(html)))]);
    return filled ? filled.parts.map((part) => ('gap' in part ? `[${part.gap}]` : part.text)).join('') : null;
  };

  it('leaves out words that say "not" a second time (etteivät nurkat täyty liasta enkä)', () => {
    const html = 'Born in Leningrad, Raisa looked that the <b>corners</b> were <b>not filled</b> with <b>dirt</b>, and neither did I';
    expect(line('not … and not, neither … nor', html)).toBeNull();
    expect(line('neither … nor', html)).toBeNull();
  });
  it('leaves out words that stand apart in the translation', () => {
    expect(line('by …', 'The <b>rocks</b> that he saw were <b>formed</b>.')).toBeNull();
  });
  it('keeps the small words between them, and the commas', () => {
    expect(line('whereas …', '<b>The quality of products</b> and <b>services</b> is often good')).toBe('whereas [the quality of products and services]');
    expect(line('both … and', 'both <b>police, municipal people, family</b> and friends')).toBe('both [police, municipal people, family] and');
    expect(line('toward …', 'He surrendered to <b>U.S. troops</b>.')).toBe('toward [U.S. troops]');
  });
  it('drops small words left hanging at the ends', () => {
    expect(line('may have (done)', 'It may have <b>cost the</b> town')).toBe('may have [cost]');
    expect(line('with …', 'He <b>and the ridicule</b>')).toBe('with [the ridicule]');
    expect(line('despite …', 'though <b>I was</b> late')).toBeNull();
    expect(line('so that …', 'so <b>that there</b> are none')).toBeNull();
  });
  it('puts the verb in the form its place asks for', () => {
    expect(line('must, have to', 'I had <b>to buy</b> it')).toBe('must [buy]');
    expect(line('has done, have done', 'They <b>saw</b> it')).toBe('has [seen]');
    expect(line('has gone, has come (the perfect of verbs of moving)', 'It <b>lasted</b> long')).toBe('has [lasted]');
    expect(line('keep (doing)', 'It goes on <b>to work</b>')).toBe('keep [working]');
    expect(line('keep (doing)', 'It keeps <b>to quit</b>')).toBe('keep [quitting]');
    expect(line('be (doing)', 'They <b>were also looking for</b> it')).toBe('be [also looking for]');
    expect(line('start to', 'He <b>started to cry</b>')).toBe('start to [cry]');
    expect(line('was doing', 'It <b>was considered</b> good')).toBe('was [considered]');
  });
  it('leaves a verb\'s place unfilled when the words are no verb', () => {
    expect(line('can, must', '<b>He</b> can <b>receive</b> it')).toBeNull();
    expect(line('has done', '<b>thousands</b> of them')).toBeNull();
    expect(line('can', 'It <b>also</b> can')).toBeNull();
    expect(line('want to', 'He wants <b>a hat</b>')).toBeNull();
    expect(line('according to', 'According to <b>the doctor</b>')).toBe('according to [the doctor]');
  });
  it('says nothing twice', () => {
    expect(line('can', 'He <b>can</b>')).toBeNull();
    expect(line('must', 'It <b>has to be developed</b>')).toBe('must [be developed]');
    expect(line('be going to (do)', 'It is going to <b>be</b> late')).toBe('be going to [be]');
    expect(line('as … as (så stor som: as big as)', 'as <b>big</b> as')).toBe('as [big] as (så stor som: as big as)');
  });
  it('leaves out what says nothing once the words of the definition are gone', () => {
    expect(line('more … than', '<b>more for</b> them')).toBeNull();
    expect(line('the most', 'the <b>most arduous</b> of them')).toBe('the most [arduous]');
    expect(line('more … than', '<b>fortunate that</b> he came')).toBe('more [fortunate] than');
  });
  it('keeps words in another script out', () => {
    expect(line('by …', 'by the <b>解 解</b>')).toBeNull();
  });
  it('puts no words after an example, a note or a quoted word in the definition', () => {
    expect(fillDefinition('must (be done): minun on mentävä, I must go', ['ensure'])).toBeNull();
    expect(fillDefinition('in order to, to; also "of (do)ing" after a word such as fear', ['save'])?.parts).toEqual([{ text: 'in order to ' }, { gap: 'save' }]);
    expect(fillDefinition('is (being) done (the passive)', ['stored there'])).toEqual({ parts: [{ text: 'is (being) ' }, { gap: 'stored there' }], rest: 'the passive' });
    expect(fillDefinition('after (something happened)', ['he left'])?.parts).toEqual([{ text: 'after ' }, { gap: 'he left' }]);
  });
  it('takes the page\'s own words as they are', () => {
    expect(fillDefinition('is … now', ['not'], ['page'])?.parts).toEqual([{ text: 'is ' }, { gap: 'not' }, { text: ' now' }]);
  });
});
