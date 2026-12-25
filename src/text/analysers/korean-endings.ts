/**
 * What a Korean word's endings and particles add to it, in a few plain English words (Ane, 14 Dec: "the verbs with
 * particles should say what the particles add, not just what the verb means. same as expressions in spanish").
 *
 * The analyser leaves each word's grammar after its last dictionary word as Kiwi's morphemes, each with its tag
 * (었/EP, 더니/EC: see Token.endings). The word panel shows them in a row under the word: "-었 past + -더니 and then".
 *
 * The table covers the forms that make up 98% of the endings and particles in eight Korean books (novels, a science
 * book, fantasy: measured 14 Dec). Each form is listed once, by the spelling it takes after a vowel and with the -어
 * vowel: shapes that differ only by 으, 아/어/여, a contracted ㄴ/ㄹ/ㅁ or a spoken spelling (라구 for 라고) are the
 * same ending (keyOf).
 */

import { chineseEndingMeaning } from './chinese-endings';
import { doubledMeaning, isDoubledTag } from '../doubled-words';
import { japaneseEndingMeaning } from './japanese-endings';
import { boundNounGloss } from './korean-bound-nouns';

/** A piece of a word's grammar as the word panel shows it: the form as printed, its meaning when the table has one. */
export interface EndingPart {
  text: string;
  meaning: string | null;
}

const GLOSSES: Record<string, string> = {
  // Tense, honour and guess, inside the verb.
  '었/EP': 'past',
  '었었/EP': 'had (long ago)',
  '겠/EP': 'will; must be',
  '시/EP': 'polite to the subject',
  '더/EP': 'I saw back then',
  // The copula: "to be".
  '이/VCP': 'is',
  // Endings that close a sentence: how polite it is, or whether it asks.
  '습니다/EF': 'formal polite',
  'ᆸ니다/EF': 'formal polite',
  '습니까/EF': 'formal question',
  'ᆸ니까/EF': 'formal question',
  'ᆸ시다/EF': "let's (formal)",
  'ᆸ시오/EF': 'please (formal)',
  '어요/EF': 'polite',
  '에요/EF': 'polite',
  '예요/EF': 'polite',
  '세요/EF': 'please; polite',
  '어/EF': 'casual',
  '야/EF': 'casual',
  '지/EF': "you know; isn't it",
  '죠/EF': "you know; isn't it",
  '지요/EF': "you know; isn't it",
  'ᆫ다/EF': 'plain statement',
  '는다/EF': 'plain statement',
  '자/EF': "let's",
  'ᆯ까/EF': 'shall I? I wonder',
  'ᆯ까요/EF': 'shall we? (polite)',
  'ᆫ가/EF': 'I wonder',
  '는가/EF': 'I wonder',
  'ᆫ가요/EF': 'is it? (polite)',
  '나/EF': 'is it?',
  '나요/EF': 'is it? (polite)',
  '냐/EF': 'question (casual)',
  '니/EF': 'question (casual)',
  '어라/EF': 'do it (order)',
  '라/EF': 'do it (order)',
  '렴/EF': 'do it (gentle)',
  '구나/EF': 'I see!',
  '군/EF': 'I see!',
  '군요/EF': 'I see! (polite)',
  '는구나/EF': 'I see!',
  '는군/EF': 'I see!',
  '는군요/EF': 'I see! (polite)',
  '네/EF': 'oh!',
  '네요/EF': 'oh! (polite)',
  '잖아/EF': 'you know',
  '잖아요/EF': 'you know (polite)',
  '잖니/EF': 'you know',
  '거든/EF': "it's that",
  '거든요/EF': "it's that (polite)",
  '오/EF': 'old-style polite',
  '소/EF': 'old-style polite',
  '다고/EF': 'I said',
  '라고/EF': 'I said',
  '라고요/EF': 'I said (polite)',
  'ᆫ다고/EF': 'I said',
  '란다/EF': 'I tell you',
  '단다/EF': 'I tell you',
  'ᆫ단다/EF': 'I tell you',
  '답니다/EF': 'they say (polite)',
  '대/EF': 'they say',
  '대요/EF': 'they say (polite)',
  '더라/EF': 'I saw that',
  '더라고/EF': 'I saw that',
  '더군/EF': 'I saw that',
  '더군요/EF': 'I saw that (polite)',
  '더구나/EF': 'I saw that',
  '던가/EF': 'was it?',
  'ᆯ게/EF': 'I will',
  'ᆯ게요/EF': 'I will (polite)',
  'ᆯ래/EF': 'I want to; will you?',
  'ᆯ걸/EF': 'I bet; I should have',
  '는걸/EF': 'you see',
  'ᆯ세/EF': 'I will',
  '마/EF': 'I promise',
  '데/EF': 'I noticed; you know',
  '래요/EF': 'they say; do you want to?',
  '로구나/EF': 'I see!',
  '너라/EF': 'come (order)',
  '거라/EC': 'do it (order)',
  '거라/EF': 'do it (order)',
  '어야지/EF': 'must',
  '다니/EF': 'to think that!',
  '라니/EF': 'to think that!',
  '다니까/EF': 'I told you',
  '다네/EF': 'I tell you',
  '리라/EF': 'will surely',
  '로군/EF': 'I see!',
  '는데/EF': 'but; you see',
  'ᆫ데/EF': 'but; you see',
  '는데요/EF': 'but; you see (polite)',
  '니까/EF': 'because',
  '니까요/EF': 'because (polite)',
  '지만/EF': 'but',
  '고/EF': 'and',
  '게/EF': 'do it (to a junior)',
  'ᆷ/EF': 'written note style',
  // Endings that link to what comes next.
  '어/EC': 'and; so',
  '어서/EC': 'and so; because',
  '고/EC': 'and',
  '고서/EC': 'and then',
  '고는/EC': 'and then',
  '게/EC': 'so that; -ly',
  '지/EC': 'not (with 않다, 못하다)',
  '며/EC': 'and; while',
  '면서/EC': 'while',
  '면/EC': 'if; when',
  '지만/EC': 'but',
  '마는/EC': 'but',
  '냐/EC': 'asking',
  '어야/EC': 'only if; must',
  '다고/EC': 'that (said)',
  '라고/EC': 'that (said)',
  'ᆫ다고/EC': 'that (said)',
  '는다고/EC': 'that (said)',
  '냐고/EC': 'asking if',
  '느냐고/EC': 'asking if',
  '자고/EC': "saying let's",
  '고/JKQ': 'that, after a quote',
  '라고/JKQ': 'quote',
  '이라고/JKQ': 'quote',
  '자/EC': 'as soon as',
  '자마자/EC': 'as soon as',
  '는지/EC': 'whether',
  'ᆫ지/EC': 'whether; since',
  'ᆯ지/EC': 'whether (will)',
  'ᆫ가/EC': 'whether',
  '는가/EC': 'whether',
  '니/EC': 'since; when',
  '니까/EC': 'because; when',
  '는데/EC': 'and; but',
  'ᆫ데/EC': 'and; but',
  '다면/EC': 'if',
  'ᆫ다면/EC': 'if',
  '는다면/EC': 'if',
  '라면/EC': 'if it is',
  '자면/EC': 'if you want to',
  '다/EC': 'while; then',
  '다가/EC': 'while; then',
  '더니/EC': 'and then; but now',
  '어도/EC': 'even if',
  '더라도/EC': 'even if',
  'ᆯ지라도/EC': 'even if',
  '라도/EC': 'even if',
  '려고/EC': 'in order to',
  '려/EC': 'in order to',
  '러/EC': 'to (go and do)',
  '고자/EC': 'in order to',
  '려면/EC': 'if you want to',
  '라/EC': 'so; since it is',
  '라서/EC': 'because it is',
  '도록/EC': 'so that; until',
  '거나/EC': 'or',
  '든/EC': 'whether ... or',
  '든지/EC': 'whether ... or',
  '나/EC': 'but; or',
  '야/EC': 'only if',
  '듯/EC': 'as if',
  '듯이/EC': 'as if',
  '다시피/EC': 'as',
  'ᆯ까/EC': 'wondering if',
  '느라/EC': 'because (busy doing)',
  'ᆯ수록/EC': 'the more',
  '므로/EC': 'because',
  '곤/EC': 'used to',
  '건/EC': 'whether',
  '기에/EC': 'because',
  '다니/EC': 'to think that',
  '어다/EC': 'and (taking it)',
  '더라면/EC': 'if only',
  '던지/EC': 'so ... that',
  '다며/EC': 'saying that',
  '리라고/EC': 'that it would',
  '리라/EC': 'surely',
  '느니/EC': 'rather than',
  '건대/EC': 'as I',
  '노라고/EC': 'saying I',
  '구나/EC': 'I see',
  '군/EC': 'I see',
  '네/EC': 'oh',
  '오/EC': 'polite',
  '소/EC': 'polite',
  '습니다/EC': 'formal polite',
  'ᆸ니다/EC': 'formal polite',
  '어요/EC': 'polite',
  '에요/EC': 'polite',
  '예요/EC': 'polite',
  '죠/EC': "you know",
  '거든/EC': 'if; since',
  'ᆫ다/EC': 'plain statement',
  // Endings that make the verb describe a noun ("the man who ...").
  'ᆫ/ETM': 'that (did; is)',
  '는/ETM': 'that (is doing)',
  'ᆯ/ETM': 'that (will; to)',
  '던/ETM': 'that (used to)',
  '다는/ETM': 'that (says)',
  'ᆫ다는/ETM': 'that (says)',
  '는다는/ETM': 'that (says)',
  '라는/ETM': 'called; that is',
  '란/ETM': 'called; that is',
  '단/ETM': 'that (says)',
  'ᆫ단/ETM': 'that (says)',
  '자는/ETM': "that (says let's)",
  '려는/ETM': 'that (wants to)',
  '려던/ETM': 'that (was going to)',
  '리라는/ETM': 'that (will surely)',
  // Endings that make the verb a noun.
  '기/ETN': '-ing; to',
  'ᆷ/ETN': '-ing; that',
  // Particles.
  '이/JKS': 'subject',
  '가/JKS': 'subject',
  '께서/JKS': 'subject (polite)',
  '서/JKS': 'subject (counting people)',
  '이서/JKS': 'subject (counting people)',
  '을/JKO': 'object',
  '를/JKO': 'object',
  'ᆯ/JKO': 'object',
  '의/JKG': "'s; of",
  '는/JX': 'topic; as for',
  '은/JX': 'topic; as for',
  'ᆫ/JX': 'topic; as for',
  '도/JX': 'also; even',
  '만/JX': 'only',
  '까지/JX': 'until; even',
  '부터/JX': 'from',
  '나/JX': 'or; about',
  '이나/JX': 'or; about',
  '뿐/JX': 'only',
  '마다/JX': 'every',
  '요/JX': 'polite',
  '밖에/JX': 'only (with not)',
  '조차/JX': 'even',
  '마저/JX': 'even',
  '야/JX': 'only then; as for',
  '대로/JX': 'as; according to',
  '야말로/JX': 'indeed',
  '이야말로/JX': 'indeed',
  // 다 short for 다가 (어디다 두었니 "put it where", 머글인 데다 "on top of being a Muggle"); 다 "all" is an adverb (MAG).
  '다/JX': 'to; on top of',
  '든/JX': 'any',
  '란/JX': 'as for',
  '이란/JX': 'as for',
  '다가/JX': 'and then',
  // Suffixes the dictionary form leaves off (korean.ts PRODUCTIVE_SUFFIXES).
  '들/XSN': 'plural',
  '네/XSN': 'and family; the place of',
  '씩/XSN': 'each',
  '쯤/XSN': 'about',
  '째/XSN': 'the …th; whole',
  '끼리/XSN': 'among themselves',
  '짜리/XSN': 'worth',
  '어치/XSN': 'worth of',
  '가량/XSN': 'about',
  '경/XSN': 'around (a time)',
  '별/XSN': 'by (each)',
  '당/XSN': 'per',
  '내/XSN': 'within',
  '간/XSN': 'for (a time); between',
  '에/JKB': 'at; to; in',
  '에서/JKB': 'at; from',
  '에서부터/JKB': 'starting from',
  '로/JKB': 'to; with; as',
  '에게/JKB': 'to',
  '한테/JKB': 'to',
  '께/JKB': 'to (polite)',
  '더러/JKB': 'to',
  '에게서/JKB': 'from',
  '한테서/JKB': 'from',
  '로부터/JKB': 'from',
  '처럼/JKB': 'like',
  '같이/JKB': 'like',
  '과/JKB': 'with',
  '와/JKB': 'with',
  '하고/JKB': 'with',
  '랑/JKB': 'with',
  '보다/JKB': 'than',
  '만큼/JKB': 'as much as',
  '서/JKB': 'at; from',
  '로서/JKB': 'as',
  '로써/JKB': 'by means of',
  '에다/JKB': 'onto',
  '과/JC': 'and',
  '와/JC': 'and',
  '이나/JC': 'or',
  '나/JC': 'or',
  '하고/JC': 'and',
  '랑/JC': 'and',
  '이/JKC': 'become; not (with 되다, 아니다)',
  '가/JKC': 'become; not (with 되다, 아니다)',
  '야/JKV': 'calling someone',
  '아/JKV': 'calling someone',
  '이여/JKV': 'calling someone (poetic)',
  '여/JKV': 'calling someone (poetic)',
};

/** 것 "thing", and its spoken spellings, which after -ㄹ and before 이다 make the future: 할 것이다, 할 거야. */
const THING = new Set(['것', '거', '꺼']);

/** Helping verbs written onto a verb after its ending (읽어주다, 자고있다), by their stem: what each adds. */
const HELPING_VERBS: Record<string, string> = {
  주: 'for someone',
  드리: 'for someone (polite)',
  보: 'try',
  버리: 'completely; end up',
  있: '-ing; is in a state',
  계시: '-ing (polite)',
  가: 'keep on; going',
  오: 'has been; coming',
  놓: 'in advance',
  두: 'keep; in advance',
  내: 'all the way through',
  지: 'become; get',
  싶: 'want to',
  하: 'shows a feeling',
  않: 'not',
  못하: 'cannot',
  말: "don't; stop",
  대: 'keep doing',
  나: 'finish',
  치우: 'get it over with',
  쌓: 'keep doing',
  빠지: 'utterly',
};

/** An ending and the helping verb after it that mean more together than the helping verb alone, by the ending's key. */
const ENDING_AND_HELPER: Record<string, string> = {
  '어야 하': 'must; have to',
  '어야 되': 'must; have to',
  '곤 하': 'used to',
  '게 하': 'make (someone) do',
  '게 되': 'end up; come to',
  '려고 하': 'try to; be about to',
  '려 하': 'try to; be about to',
  '고자 하': 'intend to',
  '도록 하': 'make sure to',
  '면 하': 'wish; hope',
  '고 말': 'end up (doing)',
  '나 싶': 'wonder if',
  'ᆫ가 싶': 'wonder if',
  '고 있': '-ing (in progress)',
  '어 있': 'is in a state (after)',
  'ᆯ까 보': 'afraid that; might',
  '고 보': 'and then (realize)',
  '고 나': 'after finishing',
  '고 싶': 'want to',
  '지 않': 'not',
  '지 못하': 'cannot',
  '지 말': "don't",
  '나 보': 'seems; I guess',
  'ᆫ가 보': 'seems; I guess',
};

/** Compatibility jamo for the trailing consonants Kiwi writes alone (ᆫ is ㄴ), so that the reader sees the letter they know. */
const SHOWN_JAMO: Record<string, string> = { ᆫ: 'ㄴ', ᆯ: 'ㄹ', ᆷ: 'ㅁ', ᆸ: 'ㅂ', ᆻ: 'ㅆ' };

/**
 * The table's key for a form: 으 at the start dropped (으면 is 면), the -아/-여 vowel spelled -어 (았 is 었, 아서 is
 * 어서), and for an ending 을, 은 and 음 at the start spelled as the contracted letter (을까 is ᆯ까). Particles keep
 * 은 and 을, which are their own words there.
 */
function keyOf(form: string, tag: string): string {
  let key = form.length > 1 && form.startsWith('으') ? form.slice(1) : form;
  if (tag.startsWith('E')) {
    key = key.replace(/^[아여]/, '어').replace(/^였/, '었').replace(/^았/, '었');
    key = key.replace(/^을/, 'ᆯ').replace(/^은/, 'ᆫ').replace(/^음/, 'ᆷ');
    // Spoken spellings: 라구 is 라고, ᆯ께 is ᆯ게.
    key = key.replace(/구(요)?$/, '고$1').replace(/께(요)?$/, '게$1');
  }
  return `${key}/${tag}`;
}

/** What one ending or particle means, or undefined when the table does not list it. */
export function endingMeaning(form: string, tag: string): string | undefined {
  return GLOSSES[keyOf(form, tag)];
}

const endingKey = (ending: string): string => keyOf(ending, 'EC').replace(/\/EC$/, '');
const togetherMeaning = (ending: string, helper: string): string | undefined => ENDING_AND_HELPER[`${endingKey(ending)} ${helper}`];

/** Whether an ending and the stem of a helping verb are one piece of grammar with a meaning to show: -고 있다, -어 주다. */
export function isHelpedEnding(ending: string, helper: string): boolean {
  return togetherMeaning(ending, helper) !== undefined || (endingKey(ending) === '어' && helper in HELPING_VERBS);
}

/** The tags of the grammar a word's dictionary word is followed by: endings, particles and the copula. */
export function isEndingTag(tag: string): boolean {
  // 아니 (VCN) is not among them: 아니다 "not to be" is a word of its own, written apart (사람이 아니라).
  return tag.startsWith('E') || tag.startsWith('J') || tag === 'VCP';
}

/**
 * A word's endings as the word panel shows them, from Token.endings ("었/EP 더니/EC"): each as printed with a hyphen
 * before it ("-었"), with its meaning; an ending and the helping verb or bound noun after it as one piece ("-어 주다
 * for someone"). The plain statement ending -다 is left out, since the dictionary form already ends in it. Null when
 * nothing is left to show. `partOfSpeech`: the word type of the definition shown, for a Thai doubled word (doubled-words.ts).
 */
export function shownEndings(endings: string | undefined, partOfSpeech: string | null = null): EndingPart[] | null {
  if (!endings) return null;
  const pieces = endings.split(' ').map((piece) => {
    const slash = piece.lastIndexOf('/');
    return { form: piece.slice(0, slash), tag: piece.slice(slash + 1) };
  });
  const parts: EndingPart[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const { form, tag } = pieces[i]!;
    const next = pieces[i + 1];
    if (form === '지' && tag === 'EC' && next?.form === '않' && pieces[i + 2]?.tag === 'EF') {
      // -지 않 inside one word is -잖-, "you know": 죽잖아 is "it dies, you know", never "it does not die", which is
      // written apart (죽지 않아). Hand check of modern Korean pages, 18 Dec 2026: two in one page read as "not".
      const last = pieces[i + 2]!.form;
      parts.push({ text: `-잖${last.replace(/^[아어]/, '아')}`, meaning: /요$/.test(last) ? 'you know (polite)' : 'you know' });
      i += 2;
    } else if (tag === 'EC' && next?.tag === 'VX') {
      // An ending and the helping verb after it are one piece of grammar: -어 주다 "for someone".
      parts.push({ text: `${shownForm(form)} ${next.form}다`, meaning: togetherMeaning(form, next.form) ?? HELPING_VERBS[next.form] ?? null });
      i++;
    } else if (tag === 'ETM' && next?.tag === 'NNB') {
      // So are a verb's -ㄹ form and the bound noun after it: -ㄹ 것이다 "will", -ㄴ 채 "still".
      const copula = pieces[i + 2]?.tag === 'VCP';
      const will = keyOf(form, tag) === 'ᆯ/ETM' && THING.has(next.form) && copula;
      parts.push({ text: `${shownForm(form)} ${next.form}${will ? '이다' : ''}`, meaning: will ? 'will; is going to' : (boundNounGloss(next.form, true) ?? null) });
      i += will ? 2 : 1;
    } else if (isDoubledTag(tag)) {
      // A word said twice (doubled-words.ts): "看 said twice: a little, give it a go"; a Thai one's meaning by its definition's word type.
      parts.push({ text: form, meaning: doubledMeaning(tag, partOfSpeech) });
    } else if (tag === 'ZH') {
      // A Chinese verb's result or direction (chinese-endings.ts): …不懂 "can't understand".
      parts.push({ text: form.endsWith('…') ? form : `…${form.replace(/^[=+]/, '')}`, meaning: chineseEndingMeaning(form) });
    } else if (tag === 'JA') {
      // A Japanese ending (japanese-endings.ts): 〜ている "is doing".
      parts.push({ text: `〜${form}`, meaning: japaneseEndingMeaning(form) });
    } else if (!(form === '다' && tag === 'EF')) {
      parts.push({ text: tag === 'VCP' ? form : shownForm(form), meaning: endingMeaning(form, tag) ?? null });
    }
  }
  return parts.length > 0 ? parts : null;
}

/** An ending as the reader sees it: with a hyphen before it, its contracted letters as the letters they know (-ㄴ). */
function shownForm(form: string): string {
  return '-' + [...form].map((letter) => SHOWN_JAMO[letter] ?? letter).join('');
}
