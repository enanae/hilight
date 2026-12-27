/**
 * Where the stress falls in each word a Piper voice says, for languages espeak-ng guesses it badly in. Ukrainian stress
 * follows no rule a reader could see, and espeak-ng has almost no word list for it: it stressed 61 in 100 of the 3,000
 * commonest words right (24 Dec 2026). The voice does stress the vowel it is told to, so the mark is moved to the one a
 * dictionary gives: a list that travels with the voice (stress.txt, written by tools/build-voice-stress.py).
 */

/** The mark espeak-ng puts before the stressed vowel. */
const STRESS = 'ˈ';
/** The stress mark of learners' texts and dictionaries, after the vowel (молоко́). */
const ACUTE = '\u0301';
const VOWEL_LETTER = /[аеєиіїоуюя]/iu;
const VOWEL_SOUND = /[aɑɛeɪiɨoɔuʊɐəʌ]/u;

/** Each word with its stressed vowel, counted from 0. */
export type StressList = ReadonlyMap<string, number>;

/** The list from its file: a line for each vowel ("0", "1"...), a tab, then the words stressed there; "#" starts a remark. */
export function readStressList(file: string): StressList {
  const list = new Map<string, number>();
  for (const line of file.split('\n')) {
    if (line.startsWith('#') || !line) continue;
    const [vowel, words] = line.split('\t');
    for (const word of (words ?? '').split(' ')) list.set(word, Number(vowel));
  }
  return list;
}

const vowelsIn = (letters: string): number => [...letters].filter((letter) => VOWEL_LETTER.test(letter)).length;

/** The stressed vowel of a word as printed: where the text itself marks it, else where the list has it. */
function stressedVowel(printed: string, list: StressList): number | undefined {
  const word = printed.toLowerCase().normalize('NFD').replace(/и\u0306/gu, 'й').replace(/і\u0308/gu, 'ї');
  const marked = word.indexOf(ACUTE);
  if (marked > 0) return vowelsIn(word.slice(0, marked)) - 1;
  return list.get(word.replace(/[’ʼ]/gu, "'").replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''));
}

/** A word's sounds with the stress before the vowel given, or as they are when they do not have the word's vowels. */
function stressAt(sounds: readonly string[], vowel: number, vowels: number): readonly string[] {
  const plain = sounds.filter((sound) => sound !== STRESS);
  const places = plain.flatMap((sound, i) => (VOWEL_SOUND.test(sound) ? [i] : []));
  const place = places[vowel];
  if (places.length !== vowels || place === undefined) return sounds;
  return [...plain.slice(0, place), STRESS, ...plain.slice(place)];
}

/** The sounds between spaces, one row for each word said. */
function wordsOf(sounds: readonly string[]): string[][] {
  const words: string[][] = [[]];
  for (const sound of sounds) {
    if (sound === ' ') words.push([]);
    else words.at(-1)!.push(sound);
  }
  return words;
}

/** espeak-ng's sounds for a text, each word stressed as the list has it. Unchanged where the words cannot be paired. */
export function withStress(text: string, sounds: readonly string[], list: StressList): readonly string[] {
  const printed = text.split(/\s+/u).filter((word) => /\p{L}/u.test(word));
  const said = wordsOf(sounds);
  if (printed.length !== said.length) return sounds;
  return said.flatMap((word, i) => {
    const vowel = stressedVowel(printed[i]!, list);
    const stressed = vowel === undefined ? word : stressAt(word, vowel, vowelsIn(printed[i]!));
    return i === 0 ? stressed : [' ', ...stressed];
  });
}
