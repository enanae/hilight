/**
 * What Korean bound nouns and counters mean where they stand (Ane, 14 Dec: 번 in 한 번 shown as 벌다 "to earn", 채 in
 * 진 채 as "a whip", 판 in 판인데 as "board"). A bound noun never stands alone: it follows a verb's -ㄴ/-ㄹ/-는 form
 * (진 채 "still wearing", 죽을 판 "about to die") or a number (한 번 "once", 두 채 "two houses"). The dictionaries list
 * the same spelling as several nouns, and the sense they put first is seldom the bound one, so the analyser gives the
 * word its gloss here, picked by what comes before it (see Token.gloss).
 *
 * The list holds the bound nouns that make up 99% of those in eight Korean books (measured 14 Dec), each with its
 * sense after a verb and its sense after a number or noun. A blank sense leaves the dictionary to say it.
 */

/** [after a verb's -ㄴ/-ㄹ/-는 form, after a number or anything else]. */
const BOUND_NOUNS: Record<string, readonly [string, string]> = {
  것: ['thing; the fact that', 'thing'],
  거: ['thing; the fact that', 'thing'],
  꺼: ['thing; the fact that', 'thing'],
  수: ['way; can (with 있다, 없다)', ''],
  때문: ['because of', 'because of'],
  번: ['time (once, twice ...)', 'time (once, twice ...); number'],
  년: ['', 'year'],
  중: ['in the middle of', 'among; during'],
  듯: ['as if', 'as if'],
  듯이: ['as if', 'as if'],
  데: ['place; case; doing', 'place'],
  개: ['', 'piece, item (counter)'],
  채: ['still; as it is', 'house, building (counter)'],
  명: ['', 'person, people (counter)'],
  뿐: ['only; just', 'only'],
  쪽: ['', 'side; page'],
  적: ['the time when; ever', 'the time when'],
  분: ['person (polite)', 'minute; person (polite)'],
  자: ['person who', 'person'],
  터: ['plan to; situation', 'plan; situation'],
  가지: ['', 'kind, sort (counter)'],
  씨: ['', 'Mr, Ms'],
  줄: ['how to; that (with 알다, 모르다)', 'line; row'],
  만: ['after (time)', 'after (time)'],
  등: ['and so on', 'and so on'],
  살: ['', 'years old'],
  초: ['', 'second'],
  원: ['', 'won (Korean money)'],
  병: ['', 'bottle (counter)'],
  벌: ['', 'set, suit (counter for clothes)'],
  송이: ['', 'flower, bunch (counter)'],
  그루: ['', 'tree, plant (counter)'],
  인분: ['', 'portion, serving (of food)'],
  위: ['', 'place, rank (1위: first place)'],
  박: ['', 'night (of a stay)'],
  일: ['', 'day'],
  배: ['', 'times (as much)'],
  간: ['', 'between; for (a time)'],
  세: ['', 'years old'],
  식: ['way; style', 'way; style'],
  바: ['what; the way', 'what; the way'],
  척: ['pretending', 'ship (counter); foot (length)'],
  체: ['pretending', 'pretending'],
  대: ['', 'vehicle, machine (counter)'],
  대로: ['as; the moment', 'as; according to'],
  지: ['since (time)', 'since (time)'],
  마리: ['', 'animal (counter)'],
  시: ['', "o'clock"],
  편: ['tending to; side', 'side; volume'],
  만큼: ['as much as', 'as much as'],
  따위: ['and such', 'and such'],
  셈: ['amounts to; as good as', 'count; reckoning'],
  뻔: ['nearly (but did not)', 'nearly'],
  리: ['reason (with 없다)', 'li (distance)'],
  바람: ['because of; as a result of', 'because of'],
  외: ['besides', 'besides; other than'],
  장: ['', 'sheet (counter)'],
  법: ['way; tends to', 'way; law'],
  권: ['', 'book, volume (counter)'],
  양: ['as if; intending', 'amount'],
  지경: ['state; point (of)', 'state; point'],
  마련: ['bound to', 'bound to'],
  바퀴: ['', 'turn, round (counter)'],
  무렵: ['around the time', 'around the time'],
  모금: ['', 'sip, mouthful (counter)'],
  나름: ['depends on', 'in its own way'],
  발짝: ['', 'step (counter)'],
  참: ['about to; just then', 'while; break'],
  여지: ['room for', 'room for'],
  즈음: ['around the time', 'around the time'],
  통: ['amid; because of', 'letter, call, container (counter)'],
  군데: ['', 'place, spot (counter)'],
  둥: ['whether ... or', 'whether ... or'],
  나위: ['need (with 없다)', 'need'],
  겸: ['and also; while at it', 'and also'],
  김: ['while at it', 'while at it'],
  판: ['situation; about to', 'round, game (counter)'],
  겨를: ['time to spare', 'time to spare'],
  움큼: ['', 'handful (counter)'],
  마당: ['at the point when', 'at the point when'],
  모양: ['seem; look like', 'shape; look'],
  탓: ['because of (blame)', 'because of (blame)'],
};

/** A month, a year or an age, whose beginning 초 is (이번 달 초 "early this month"), not a second. */
const HAS_A_BEGINNING = /(?:달|월|년|해|년대|세기|시대|학기|분기)$/u;

/**
 * The gloss of a bound noun or counter in its place, or undefined when the list leaves it to the dictionary.
 * `afterVerb`: whether the word before it is a verb's -ㄴ/-ㄹ/-는 form (진 채), not a number or noun (두 채).
 * `before`: the dictionary form of the word before it, where there is one.
 */
export function boundNounGloss(noun: string, afterVerb: boolean, before?: string): string | undefined {
  if (noun === '초' && before && HAS_A_BEGINNING.test(before)) return 'beginning, early part';
  const senses = BOUND_NOUNS[noun];
  if (!senses) return undefined;
  return senses[afterVerb ? 0 : 1] || undefined;
}
