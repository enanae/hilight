/** A short sentence per language, and two words of it: the font preview in Settings and the start page's drawn page. */

/** A short neutral sentence per language for the font preview in Settings. */
const SAMPLE_SENTENCES: Record<string, string> = {
  en: 'The quick brown fox jumps over the lazy dog.',
  es: 'El veloz zorro marrón salta sobre el perro perezoso.',
  fr: 'Le renard brun rapide saute par-dessus le chien paresseux.',
  de: 'Der schnelle braune Fuchs springt über den faulen Hund.',
  it: 'La rapida volpe marrone salta sopra il cane pigro.',
  pt: 'A rápida raposa marrom salta sobre o cão preguiçoso.',
  ko: '빠른 갈색 여우가 게으른 개를 뛰어넘습니다.',
  ja: '素早い茶色の狐がのろまな犬を飛び越える。',
  zh: '敏捷的棕色狐狸跳过了懒惰的狗。',
  ar: 'الثعلب البني السريع يقفز فوق الكلب الكسول.',
  ru: 'Быстрая коричневая лиса перепрыгивает через ленивую собаку.',
  uk: 'Швидка руда лисиця перестрибує через ледачого собаку.',
  hi: 'तेज़ भूरी लोमड़ी आलसी कुत्ते के ऊपर से कूदती है।',
  th: 'สุนัขจิ้งจอกสีน้ำตาลกระโดดข้ามสุนัขขี้เกียจ',
  vi: 'Con cáo nâu nhanh nhẹn nhảy qua con chó lười.',
  tr: 'Hızlı kahverengi tilki tembel köpeğin üzerinden atlar.',
  id: 'Rubah cokelat yang cepat melompati anjing yang malas.',
  pl: 'Szybki brązowy lis przeskakuje nad leniwym psem.',
  nl: 'De snelle bruine vos springt over de luie hond.',
  sv: 'Den snabba bruna räven hoppar över den lata hunden.',
  nb: 'Den raske brune reven hopper over den late hunden.',
  da: 'Den hurtige brune ræv springer over den dovne hund.',
  fi: 'Nopea ruskea kettu hyppää laiskan koiran yli.',
};

/** The font preview's sentence in a language (English when the language has none), with the text direction to set. */
export function fontSample(code: string): { text: string; lang: string; dir: 'ltr' | 'rtl' } {
  const text = SAMPLE_SENTENCES[code];
  if (text === undefined) return { text: SAMPLE_SENTENCES.en!, lang: 'en', dir: 'ltr' };
  return { text, lang: code, dir: code === 'ar' ? 'rtl' : 'ltr' };
}

/** Two words of the font preview's sentence (fox, dog) per language: the start page shows them as a new word and a word being learned (R16 T1). */
const SAMPLE_WORDS: Record<string, readonly [string, string]> = {
  en: ['fox', 'dog'],
  es: ['zorro', 'perro'],
  fr: ['renard', 'chien'],
  de: ['Fuchs', 'Hund'],
  it: ['volpe', 'cane'],
  pt: ['raposa', 'cão'],
  ko: ['여우', '개'],
  ja: ['狐', '犬'],
  zh: ['狐狸', '狗'],
  ar: ['الثعلب', 'الكلب'],
  ru: ['лиса', 'собака'],
  uk: ['лисиця', 'собака'],
  hi: ['लोमड़ी', 'कुत्ता'],
  th: ['สุนัขจิ้งจอก', 'สุนัข'],
  vi: ['cáo', 'chó'],
  tr: ['tilki', 'köpek'],
  id: ['rubah', 'anjing'],
  pl: ['lis', 'pies'],
  nl: ['vos', 'hond'],
  sv: ['räv', 'hund'],
  nb: ['rev', 'hund'],
  da: ['ræv', 'hund'],
  fi: ['kettu', 'koira'],
};

/** A new word and a word being learned in the language (English words when the language has none), with its tag and direction. */
export function sampleWords(code: string): { words: readonly [string, string]; lang: string; dir: 'ltr' | 'rtl' } {
  const words = SAMPLE_WORDS[code];
  if (words === undefined) return { words: SAMPLE_WORDS.en!, lang: 'en', dir: 'ltr' };
  return { words, lang: code, dir: code === 'ar' ? 'rtl' : 'ltr' };
}

/** How fox and dog are written inside the font preview's sentence where it uses another form of the word. */
const SAMPLE_FORMS_IN_SENTENCE: Record<string, readonly [string, string]> = {
  id: ['Rubah', 'anjing'],
  ru: ['лиса', 'собаку'],
  uk: ['лисиця', 'собаку'],
  hi: ['लोमड़ी', 'कुत्ते'],
  tr: ['tilki', 'köpeğin'],
  pl: ['lis', 'psem'],
  sv: ['räven', 'hunden'],
  nb: ['reven', 'hunden'],
  fi: ['kettu', 'koiran'],
};

/** The font preview's sentence cut around its fox and its dog, for the start page's small drawn page (story GS1). */
export interface SamplePage {
  before: string;
  fox: string;
  between: string;
  dog: string;
  after: string;
  lang: string;
  dir: 'ltr' | 'rtl';
}

/** The sentence of fontSample cut at its two sample words, the fox first; null when either is not found in it. */
export function samplePage(code: string): SamplePage | null {
  const { text, lang, dir } = fontSample(code);
  const [fox, dog] = SAMPLE_FORMS_IN_SENTENCE[lang] ?? sampleWords(lang).words;
  const foxAt = text.indexOf(fox);
  const dogAt = foxAt < 0 ? -1 : text.indexOf(dog, foxAt + fox.length);
  if (foxAt < 0 || dogAt < 0) return null;
  return {
    before: text.slice(0, foxAt),
    fox,
    between: text.slice(foxAt + fox.length, dogAt),
    dog,
    after: text.slice(dogAt + dog.length),
    lang,
    dir,
  };
}
