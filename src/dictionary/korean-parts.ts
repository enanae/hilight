/**
 * What the parts of a Korean compound without an entry of its own mean (measured on modern text, 23 Dec 2026). The
 * parts are shown by their first definition, and Wiktionary's first is often a rare word spelled the same: 상가시장
 * "shopping street market" had 시장 "hunger", 노사합의 "agreement of labor and management" had 노사 "elderly monk".
 * So a part's usual sense as a noun comes first, the one the analyser gives the word when it stands alone
 * (korean-usual-senses.ts).
 *
 * The last part is often one syllable that means something else there than as a word: 여행기 is "travel" + "record",
 * not "spirit; energy". Those meanings are listed here, from the suffixes of the Korean Learners' Dictionary
 * (한국어기초사전, CC BY-SA 2.0 KR); where a syllable stands for several, the ones with the most words come first.
 */
import type { DictionaryEntry } from '../types';
import { primaryLanguage } from '../text/word-key';

const LAST_SYLLABLES: Readonly<Record<string, string>> = {
  가: 'person (by profession); street; price',
  간: 'between; during',
  감: 'feeling',
  객: 'visitor; guest',
  경: 'around (a time); lens, glass (as in telescope, glasses)',
  계: 'field, world; system',
  곡: 'song; piece of music',
  과: 'department; subject',
  관: 'building, hall; view; official',
  구: 'opening, exit; tool; district',
  국: 'country; office, bureau; soup',
  군: 'army; group; county',
  권: 'right; ticket; area',
  금: 'money',
  급: 'level; class',
  기: 'machine; device; period; record',
  난: 'shortage; difficulty',
  단: 'group',
  담: 'story',
  대: 'range; belt; stand',
  도: 'picture, map; island; degree; province',
  동: 'neighbourhood; building',
  력: 'power; ability',
  령: 'order, law; territory',
  로: 'road, street; furnace',
  론: 'theory; argument',
  료: 'fee',
  류: 'kind; type',
  률: 'rate; ratio',
  명: 'name',
  문: 'text; door, gate',
  물: 'thing, material; water',
  민: 'people; residents',
  발: 'departing from; shot',
  범: 'criminal; offender',
  법: 'method; law',
  별: 'by, according to; star',
  복: 'clothes',
  부: 'department; part',
  분: 'part; portion',
  비: 'cost; fee',
  사: 'person (by profession); company; history',
  산: 'made in; mountain',
  상: 'award; merchant; in terms of',
  생: 'student; born in',
  석: 'seat; stone',
  선: 'line; ship',
  설: 'theory; rumour',
  성: 'quality; nature',
  세: 'tax; age',
  소: 'place; office',
  수: 'number; person (by profession)',
  순: 'order',
  술: 'technique; skill',
  시: 'when, at the time of; city',
  식: 'style, method; ceremony',
  실: 'room',
  심: 'heart; feeling',
  액: 'amount of money; liquid',
  어: 'language; word',
  업: 'business; industry',
  용: 'for the use of',
  원: 'member, staff; institution',
  율: 'rate; ratio',
  인: 'person',
  일: 'day; date',
  자: 'person',
  작: 'work (of art)',
  장: 'place; head, chief; letter, certificate',
  적: 'having the quality of',
  전: 'match, battle; exhibition; before',
  점: 'point; store',
  제: 'system; festival; medicine',
  족: 'people, tribe; group',
  종: 'kind; breed',
  주: 'owner; alcohol; stock',
  증: 'symptom, illness; certificate',
  중: 'during, in the middle of',
  지: 'place; paper; magazine',
  진: 'group (of people)',
  집: 'house; collection (book)',
  차: 'car; difference; tea',
  책: 'measure, plan; book',
  청: 'government office',
  체: 'body; form',
  촌: 'village',
  층: 'floor; class, group of people',
  치: 'value; amount',
  탕: 'soup',
  파: 'group, faction; wave',
  판: 'edition; board',
  표: 'table, chart; ticket; mark',
  품: 'goods; item',
  풍: 'style; wind',
  하: 'under',
  학: 'study of; science',
  행: 'bound for; line',
  형: 'type; shape',
  호: 'number; name of a ship',
  화: 'becoming, making; painting; shoes; currency',
  회: 'association; meeting; time (occurrence)',
};

/** The last syllable after the name of a place: 뉴욕시 is "New York" + "city", not "when" (26 Dec 2026). */
const LAST_SYLLABLES_AFTER_NAMES: Readonly<Record<string, string>> = {
  시: 'city',
  주: 'state',
  도: 'province; island',
};

/**
 * A number written in letters: 십오 "fifteen", 스무 "twenty", 몇 "a few". What follows it in one word is counted by it:
 * 십오분 is "fifteen minutes", not "fifteen" + "part", and 삼십초 no "candle" (27 Dec 2026).
 */
const NUMBER = /^(?:[일이삼사오육칠팔구십백천만억]+|(?:열|스물|서른|마흔|쉰|예순|일흔|여든|아흔)?(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)|열|스무|서른|마흔|쉰|예순|일흔|여든|아흔|몇)$/u;

/** The sense of a syllable that starts a longer word: 총책임자 is "general" + "person in charge", not "gun" (25 Dec 2026). */
const FIRST_SYLLABLES: Record<string, string> = {
  각: 'each',
  고: 'high',
  구: 'old, former',
  다: 'many',
  대: 'large; against',
  맨: 'bare',
  무: 'without',
  반: 'against; half',
  본: 'main; this',
  부: 'deputy; not',
  불: 'not',
  비: 'not',
  생: 'raw',
  소: 'small',
  신: 'new',
  역: 'reverse',
  재: 'again',
  저: 'low',
  전: 'former; whole',
  주: 'main',
  준: 'almost, semi-',
  첫: 'first',
  초: 'super-, extremely',
  총: 'total, general',
  최: 'most',
  친: 'in favour of; related by blood',
  타: 'other',
  탈: 'leaving behind, post-',
};

let koreanSenses: typeof import('../text/analysers/korean-usual-senses') | null = null;
let koreanCounters: typeof import('../text/analysers/korean-bound-nouns') | null = null;
let japaneseSuffixes: typeof import('../text/analysers/japanese-suffixes') | null = null;

/** Reads what the sense of a part is chosen from. Nothing to read outside Korean and Japanese. */
export async function loadPartSenses(language: string): Promise<void> {
  if (primaryLanguage(language) === 'ko') {
    koreanSenses ??= await import('../text/analysers/korean-usual-senses');
    koreanCounters ??= await import('../text/analysers/korean-bound-nouns');
  }
  if (primaryLanguage(language) === 'ja') japaneseSuffixes ??= await import('../text/analysers/japanese-suffixes');
}

/** The parts with the sense each most likely has in a compound first; as they are outside Korean and Japanese, or before loadPartSenses. */
export function withPartSensesRead(language: string, parts: DictionaryEntry[]): DictionaryEntry[] {
  if (parts.length < 2) return parts;
  if (primaryLanguage(language) === 'ja') return withJapaneseEnding(parts);
  if (primaryLanguage(language) !== 'ko') return parts;
  return parts.map((part, i) => {
    const asEnding = i === parts.length - 1 ? endingSense(part.word, parts[i - 1]!) : undefined;
    const asPrefix = i === 0 ? FIRST_SYLLABLES[part.word] : undefined;
    // One syllable before the last is most often a prefix (저영양 "low nutrition"), not the noun spelled like it.
    const isWord = part.word.length > 1 || i === parts.length - 1;
    const english = asPrefix ?? asEnding ?? (isWord ? koreanSenses?.usualSense(part.word, 'Noun')?.english : undefined);
    return english ? withFirst(part, english) : part;
  });
}

function endingSense(syllable: string, before: DictionaryEntry): string | undefined {
  const afterName = before.definitions[0]?.partOfSpeech === 'Proper noun' ? LAST_SYLLABLES_AFTER_NAMES[syllable] : undefined;
  const counted = NUMBER.test(before.word) ? counterSense(syllable) : undefined;
  return afterName ?? counted ?? LAST_SYLLABLES[syllable];
}

function counterSense(syllable: string): string | undefined {
  return koreanCounters?.boundNounGloss(syllable, false) ?? koreanSenses?.usualSense(syllable, 'Bound')?.english;
}

/** The same, once what it needs is read. */
export async function withPartSenses(language: string, parts: DictionaryEntry[]): Promise<DictionaryEntry[]> {
  await loadPartSenses(language);
  return withPartSensesRead(language, parts);
}

/** A Japanese compound's last part with the sense it has at the end of a word: 速度法 is "speed" + "method", 二軒 "two" + "(counts houses)". */
function withJapaneseEnding(parts: DictionaryEntry[]): DictionaryEntry[] {
  const last = parts.at(-1)!;
  const english = japaneseSuffixes?.japaneseSuffixSense(last.word, parts.at(-2)!.word);
  return english ? [...parts.slice(0, -1), withFirst(last, english)] : parts;
}

function withFirst(part: DictionaryEntry, text: string): DictionaryEntry {
  const others = part.definitions.filter((definition) => definition.text !== text);
  return { ...part, definitions: [{ partOfSpeech: 'Noun', text }, ...others] };
}
