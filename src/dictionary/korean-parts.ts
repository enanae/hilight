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

const LAST_PARTS: Readonly<Record<string, string>> = {
  가: 'person (by profession); street; price',
  간: 'between; during',
  감: 'feeling',
  객: 'visitor; guest',
  경: 'around (a time); lens, glass (as in telescope, glasses)',
  계: 'field, world; system',
  곡: 'song; piece of music',
  과: 'department; subject',
  관: 'view; building, hall; official',
  교: 'religion; bridge; school',
  구: 'opening, exit; tool; district',
  국: 'country; office, bureau; soup',
  군: 'army; group; county',
  궁: 'palace',
  권: 'right; ticket; area',
  금: 'money',
  급: 'level; class',
  기: 'machine; device; period; record',
  꾼: 'person who does something a lot',
  난: 'shortage; difficulty',
  내: 'within',
  년: 'year',
  단: 'group',
  담: 'story',
  당: 'political party',
  대: 'range; belt; stand; university',
  도: 'picture, map; island; degree; province',
  동: 'neighbourhood; building',
  땅: 'land',
  때: 'time',
  량: 'amount',
  력: 'power; ability',
  령: 'order, law; territory',
  로: 'road, street; furnace',
  론: 'theory; argument',
  료: 'fee',
  류: 'kind; type',
  률: 'rate; ratio',
  막: 'thin layer; tent',
  말: 'language, words; end (of a period)',
  망: 'network',
  면: 'side; noodles',
  명: 'name',
  문: 'text; door, gate',
  물: 'thing, material; water',
  민: 'people; residents',
  발: 'departing from; shot',
  방: 'room',
  범: 'criminal; offender',
  법: 'method; law',
  벽: 'wall',
  별: 'by, according to; star',
  병: 'illness; bottle',
  복: 'clothes',
  변: 'side, edge',
  본: 'copy, version',
  부: 'department; part',
  분: 'person (polite); part, portion',
  불: 'Buddha; fire',
  비: 'cost; fee',
  사: 'history; company; person (by profession)',
  산: 'made in; mountain',
  상: 'award; merchant; in terms of',
  색: 'colour',
  생: 'student; born in',
  서: 'document, book; office, station (as in police station)',
  석: 'seat; stone',
  선: 'line; ship',
  설: 'theory; rumour',
  성: 'quality; nature',
  세: 'tax; age',
  소: 'place; office',
  수: 'number; person (by profession)',
  순: 'order',
  술: 'technique; skill',
  시: 'when, at the time of; city; poem',
  식: 'style, method; ceremony',
  신: 'god',
  실: 'room',
  심: 'heart; feeling',
  암: 'cancer',
  애: 'child; love',
  액: 'amount of money; liquid',
  약: 'medicine',
  어: 'language; word',
  업: 'business; industry',
  역: 'station; role',
  열: 'heat',
  왕: 'king',
  용: 'for the use of',
  운동: 'movement; exercise, sport',
  원: 'member, staff; institution',
  율: 'rate; ratio',
  읍: 'town',
  인: 'person',
  일: 'day; date',
  자: 'person',
  작: 'work (of art)',
  장: 'place; head, chief; letter, certificate',
  적: 'having the quality of',
  전: 'match, battle; exhibition; before',
  점: 'point; store',
  제: 'system; festival; medicine',
  조: 'dynasty; group',
  족: 'people, tribe; group',
  종: 'kind; breed',
  주: 'owner; alcohol; stock',
  주의: '-ism, a set of beliefs',
  중: 'during, in the middle of',
  증: 'symptom, illness; certificate',
  지: 'place; paper; magazine',
  진: 'group (of people)',
  질: 'quality; doing something (often a bad habit)',
  집: 'house; collection (book)',
  쪽: 'side',
  차: 'car; difference; tea',
  책: 'measure, plan; book',
  처: 'office; place',
  청: 'government office',
  체: 'body; form',
  촌: 'village',
  측: 'side (in talks or a dispute)',
  층: 'floor; class, group of people',
  치: 'value; amount',
  탄: 'bomb; bullet; coal',
  탕: 'soup',
  통: 'container',
  틀: 'frame',
  팀: 'team',
  파: 'group, faction; wave',
  판: 'edition; board',
  폭: 'width, range',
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
  후: 'after',
};

/** The last syllable after the name of a place: 뉴욕시 is "New York" + "city", not "when" (26 Dec 2026). */
const LAST_PARTS_AFTER_NAMES: Readonly<Record<string, string>> = {
  시: 'city',
  주: 'state',
  도: 'province; island',
};

/**
 * A number written in letters: 십오 "fifteen", 스무 "twenty", 몇 "a few". What follows it in one word is counted by it:
 * 십오분 is "fifteen minutes", not "fifteen" + "part", and 삼십초 no "candle" (27 Dec 2026).
 */
const NUMBER = /^(?:수?[일이삼사오육칠팔구십백천만억]+|(?:열|스물|서른|마흔|쉰|예순|일흔|여든|아흔)?(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉)|열|스무|서른|마흔|쉰|예순|일흔|여든|아흔|몇)$/u;

/** The sense of a syllable that starts a longer word: 총책임자 is "general" + "person in charge", not "gun" (25 Dec 2026). */
const FIRST_SYLLABLES: Record<string, string> = {
  각: 'each',
  고: 'high',
  구: 'old, former',
  군: 'military',
  금: 'gold',
  남: 'south; male',
  내: 'inner',
  다: 'many',
  대: 'large; against',
  동: 'east; same',
  맨: 'bare',
  무: 'without',
  미: 'not yet; American',
  반: 'against; half',
  본: 'main; this',
  부: 'deputy; not',
  북: 'north',
  불: 'not',
  비: 'not',
  새: 'new',
  생: 'raw',
  서: 'west',
  소: 'small',
  순: 'pure',
  신: 'new',
  양: 'both; Western',
  여: 'female',
  역: 'reverse',
  옛: 'old, of the past',
  왕: 'king',
  외: 'outer',
  은: 'silver',
  재: 'again',
  저: 'low',
  전: 'former; whole',
  주: 'main',
  준: 'almost, semi-',
  중: 'middle; heavy',
  첫: 'first',
  청: 'blue',
  초: 'super-, extremely',
  총: 'total, general',
  최: 'most',
  친: 'in favour of; related by blood',
  타: 'other',
  탈: 'leaving behind, post-',
  한: 'one',
  핵: 'nuclear',
  현: 'current',
};

/** Nouns of one syllable that mean the same inside a longer word as alone: 밥먹다 is "cooked rice" + "to eat". */
const NOUNS_OF_ONE_SYLLABLE = new Set('값 강 곳 귀 글 길 꽃 꿩 끝 날 눈 닭 댁 돈 돌 땅 떡 똥 룸 물 밑 밖 밤 밥 밭 발 빛 빵 뼈 새 색 섬 손 쇠 쇼 술 숲 쌀 알 앞 옆 옷 위 잎 잔 짐 집 짝 창 책 칼 코 콩 털 터 풀 흙'.split(' '));

/**
 * Whether two pieces of a Korean word may be its parts. Nearly every syllable is some word in the dictionary, so a
 * piece of one syllable is a part only where it is known to join others: the name 아니타 was "no" + "someone", and 거리다
 * "street" + "all" (29 Dec 2026).
 */
export function mayBeKoreanParts(first: string, last: string): boolean {
  const known = (part: string, joining: Readonly<Record<string, string>>) => part.length > 1 || part in joining || NOUNS_OF_ONE_SYLLABLE.has(part);
  return known(first, FIRST_SYLLABLES) && known(last, LAST_PARTS);
}

/** A verb that is not made with 하다. A noun comes before it, not a prefix: 비오다 is "rain" + "to come", not "not". */
const NATIVE_VERB = /(?<!하)다$/u;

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
    const asPrefix = i === 0 && !NATIVE_VERB.test(parts[1]!.word) ? FIRST_SYLLABLES[part.word] : undefined;
    // One syllable before the last is most often a prefix (저영양 "low nutrition"), not the noun spelled like it.
    const isWord = part.word.length > 1 || i === parts.length - 1;
    const english = asPrefix ?? asEnding ?? (isWord ? koreanSenses?.usualSense(part.word, 'Noun')?.english : undefined);
    return english ? withFirst(part, english) : part;
  });
}

function endingSense(syllable: string, before: DictionaryEntry): string | undefined {
  const afterName = before.definitions[0]?.partOfSpeech === 'Proper noun' ? LAST_PARTS_AFTER_NAMES[syllable] : undefined;
  const counted = NUMBER.test(before.word) ? counterSense(syllable) : undefined;
  return afterName ?? counted ?? LAST_PARTS[syllable];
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
