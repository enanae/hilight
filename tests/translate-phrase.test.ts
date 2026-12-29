// @vitest-environment node
/** A phrase's translation read off its sentence's (src/phrases/translate-phrase.ts): Ane, 10 Dec, "Quita de en medio". */
import { describe, expect, it, vi } from 'vitest';

const SENTENCE = '—Quita de en medio —dijo, golpeando a Harry en las costillas.';
// As the real es-en model gives it: a space after the quote where the tag was.
const WHOLE = '“Get out of the way,” he said, hitting Harry on the ribs.';
const LATER = 'Sin darse cuenta, Marta había dejado el mapa.';
const LATER_WHOLE = 'Without realizing it, Marta had left the map.';
// As the real es-en model gives it (Ane, 10 Dec): the mark stops short of "head".
const HEAD = 'Miró alrededor, negó con la cabeza, volvió al coche.';
const HEAD_WHOLE = 'He looked around, snagged his head, returned to the car.';

// As the real ko-en model gives it (Ane, 14 Dec): the translation dropped 주린 "starved" and 듯싶은 "seemed".
const TIGER = '며칠이나 주린 듯싶은 무서운 호랑이가 기다리고 있었던 듯이 그 큰 입을 벌리고 오는 것과 딱 맞닥뜨렸습니다.';
const TIGER_WHOLE = 'I was just confronted with the big mouth open, as if a scary tiger had been waiting for me for days.';
// As the real zh-en model gives them (Ane, 29 Dec): 沾了 alone is another character, 起了 is read off two verbs.
const CITY = '活生生地吓跑了一帮开发商，在窄巷中生生铸起了一道资本的藩篱。';
const CITY_WHOLE = 'A group of developers have been scared away alive, and a capital fence has been created in the narrow alleys.';
const TIGER_OWN: Record<string, string[]> = { '며칠이나 주린 듯싶은': ['for', 'me', 'for', 'days'], 며칠이나: ['for', 'me', 'for', 'days'], 주린: [], 듯싶은: [] };

vi.mock('../src/translate/translator', () => ({
  translate: vi.fn(async (text: string) =>
    text === '沾了' ? '澾' : text === '起了' ? 'Up' : text === CITY ? CITY_WHOLE :
    text === TIGER ? TIGER_WHOLE : text === '며칠이나 주린 듯싶은' ? 'I want to be a few days.' :
    text === 'Quita de en medio' ? 'Remove from the middle' : text === SENTENCE ? WHOLE : text === 'Sin darse cuenta' ? 'Without realizing it' : text === LATER ? LATER_WHOLE : text === HEAD ? HEAD_WHOLE : text === 'negó con la cabeza' ? 'He denied with his head' : `[${text}]`,
  ),
  translateWord: vi.fn(async (before: string, word: string, after: string) =>
    word === '起了' ? { words: ['have', 'has', 'been'], sentence: CITY_WHOLE, run: null } :
    (before + word + after === TIGER && TIGER_OWN[word]) ? { words: TIGER_OWN[word], sentence: TIGER_WHOLE } :
    before === '—' && word === 'Quita de en medio' && after.startsWith(' —dijo')
      ? { words: ['Get', 'out', 'of', 'the', 'way'], sentence: '“ Get out of the way,” he said, hitting Harry on the ribs.' }
      : word === 'Sin darse cuenta'
        ? { words: ['Without', 'realizing'], sentence: LATER_WHOLE }
      : word === 'negó con la cabeza'
        ? { words: ['snagged', 'his'], sentence: HEAD_WHOLE }
      : word === 'cambia'
        ? { words: ['changes'], sentence: 'Something else entirely.' }
        : null,
  ),
}));

const { translatePhrase, translateAlone, NotTranslatedError, phraseInSentence, cutShort, doubled } = await import('../src/phrases/translate-phrase');

describe('translatePhrase', () => {
  it('reads an idiom off its sentence: "Get out of the way", not "Remove from the middle"', async () => {
    expect(await translatePhrase('Quita de en medio', SENTENCE, 'es', 'en')).toBe('Get out of the way');
  });

  it('translates the phrase alone with no sentence, or where the engine cannot say', async () => {
    expect(await translatePhrase('Quita de en medio', null, 'es', 'en')).toBe('Remove from the middle');
    expect(await translatePhrase('de en medio', 'Está de en medio.', 'es', 'en')).toBe('[de en medio]');
  });

  it('keeps the phrase alone where the sentence\'s translation has it word for word', async () => {
    expect(await translatePhrase('Sin darse cuenta', LATER, 'es', 'en')).toBe('Without realizing it');
  });

  it('does not trust a part read off a translation that marking the phrase changed', async () => {
    expect(await phraseInSentence('cambia', 'Todo cambia hoy.', 'es', 'en')).toBeNull();
  });

  it('finds nothing when the phrase is not in the sentence, or is the whole sentence', async () => {
    expect(await phraseInSentence('por supuesto', 'No lo sé.', 'es', 'en')).toBeNull();
    expect(await phraseInSentence('Quita de en medio', 'Quita de en medio', 'es', 'en')).toBeNull();
  });

  it('does not take a part cut short, ending on a word that needs another ("Snagged his")', async () => {
    expect(await phraseInSentence('negó con la cabeza', HEAD, 'es', 'en')).toBeNull();
    expect(await translatePhrase('negó con la cabeza', HEAD, 'es', 'en')).toBe('He denied with his head');
    expect(cutShort('Get out of the way', 'en')).toBe(false);
    expect(cutShort('snagged his', 'en')).toBe(true);
  });

  it('does not trust a part where the sentence\'s translation dropped most of the phrase\'s words ("for me for days")', async () => {
    expect(await phraseInSentence('며칠이나 주린 듯싶은', TIGER, 'ko', 'en')).toBeNull();
  });

  it('gives no translation where the engine answered in the language of the book (沾了: 澾)', async () => {
    await expect(translatePhrase('沾了', '也跟着沾了光。', 'zh', 'en')).rejects.toBeInstanceOf(NotTranslatedError);
    await expect(translateAlone('沾了', 'zh', 'en')).rejects.toBeInstanceOf(NotTranslatedError);
    // In Japanese a Chinese character is no sign of that.
    expect(await translateAlone('沾了', 'zh', 'ja')).toBe('澾');
  });

  it('does not join helping verbs from different places in the sentence\'s translation ("have has been")', async () => {
    expect(await phraseInSentence('起了', CITY, 'zh', 'en')).toBeNull();
    expect(await translatePhrase('起了', CITY, 'zh', 'en')).toBe('Up');
  });

  it('does not take a part with a word doubled ("So I I took with me")', () => {
    expect(doubled(['So', 'I', 'I', 'took', 'with', 'me'])).toBe(true);
    expect(doubled(['he', 'had', 'had', 'enough'])).toBe(false);
    expect(doubled(['Get', 'out', 'of', 'the', 'way'])).toBe(false);
  });
});
