/**
 * What a Japanese particle adds to the word before it, in a few plain English words, for the row under that word (Ane,
 * 1 Jan 2027, of Korean, where 책을 is one word and its row explains 을: "please use them as in korean"). 本を is two
 * words to the analysers, as the grammar patterns need them; src/app/joined-particles.ts shows them as one.
 *
 * The table covers what stands right after a word in the Japanese starter book three times or more (counted 1 Jan
 * 2027). A particle that is not listed is opened on its own. Each is listed as
 * printed, so that だった is not read as だ.
 */

/** After a noun, or where the particle means the same after any word. */
const AFTER_NOUN: Record<string, string> = {
  は: 'marks the topic: as for',
  の: "'s; of",
  を: 'marks the object',
  に: 'to; in, at, on; by',
  が: 'marks the subject',
  と: 'and; with; marks what is said or thought',
  で: 'in, at; with, by',
  も: 'also; even',
  から: 'from',
  へ: 'to, toward',
  や: 'and (among others)',
  か: 'asks a question; or',
  よ: 'stresses: you know, I tell you',
  ね: 'asks for agreement: isn’t it?',
  な: 'joins it to the next word; (at the end) isn’t it?',
  わ: 'softens or stresses',
  まで: 'until; as far as; even',
  だけ: 'only, just',
  でも: 'even; or something',
  じゃ: 'spoken では',
  とも: 'both, all; also with',
  さえ: 'even',
  こそ: 'stresses the word before it',
  しか: 'only (with a negative verb)',
  など: 'and so on, such as',
  なんか: 'such as; the likes of',
  より: 'than; from',
  ほど: 'about; as much as',
  くらい: 'about; so much that',
  ぐらい: 'about; so much that',
  ばかり: 'only, nothing but; just (did)',
  ずつ: 'each, at a time',
  だ: 'is, am, are (plain)',
  です: 'is, am, are (polite)',
  だった: 'was, were (plain)',
  でした: 'was, were (polite)',
  だろう: 'probably; I suppose',
  でしょう: 'probably; I suppose (polite)',
  ので: 'because, so',
  けど: 'but, although',
  けれど: 'but, although',
  ながら: 'while; although',
  ぞ: 'stresses (rough)',
  って: 'marks what is said; as for (spoken)',
};

/** After a verb, an adjective or だ, where the particle joins or closes a clause. */
const AFTER_CLAUSE: Record<string, string> = {
  が: 'but, although; and',
  から: 'because, so; after',
  と: 'when, if; marks what is said or thought',
  し: 'and what’s more',
  の: 'asks or explains',
  に: 'in order to; to',
  な: 'don’t; isn’t it?',
  か: 'asks a question; whether',
  だ: 'explains or stresses: it is that',
  です: 'polite',
};

/** の and ん after a verb, where they stand for a thing (読むのが好き "likes reading"): nouns to the analysers. */
const AS_NOUN: Record<string, string> = {
  の: 'like “-ing”; the one',
  ん: 'explains: it is that',
};

/** The last letters of an adjective that closes a clause (高い, 高かった); 静か and 好き take particles as nouns do. */
const INFLECTED_END = /[いた]$/u;

/** Adjectives of that second kind that happen to end in い: きれいな部屋. */
const TAKES_PARTICLES_AS_A_NOUN = /(?:きれい|綺麗|奇麗|嫌い|きらい|幸い|さいわい)$/u;

/** The word before a particle, or the particle itself: its text and its class, as the page has them. */
export interface ReadWord {
  text: string;
  wordClass: string | undefined;
}

const closesClause = ({ text, wordClass }: ReadWord): boolean => wordClass === 'Verb' || wordClass === 'Auxiliary' || (wordClass === 'Adjective' && INFLECTED_END.test(text) && !TAKES_PARTICLES_AS_A_NOUN.test(text));

/** What a particle adds to the word right before it; undefined when it is not in the tables. */
export function particleMeaning(particle: ReadWord, before: ReadWord): string | undefined {
  if (particle.wordClass === 'Noun') return AS_NOUN[particle.text];
  return (closesClause(before) ? AFTER_CLAUSE[particle.text] : undefined) ?? AFTER_NOUN[particle.text];
}
