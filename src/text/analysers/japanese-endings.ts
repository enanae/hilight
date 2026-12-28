/**
 * What a Japanese word's endings and helping verbs add to it, in a few plain English words, as korean-endings.ts does
 * for Korean (Ane, 14 Dec: "the verbs with particles should say what the particles add, not just what the verb
 * means"). The app joins a verb or adjective with what inflects it into one word (japanese.ts: 寝ている, 読んであげよう,
 * 与えてくれます), so without this the reader saw 寝る "to sleep" for 寝ている and nothing for the -ている.
 *
 * The table covers the endings a learner meets most (counted in the Japanese starter book, 17 Dec): -ている was in
 * about 190 of its words, -てしまう in about 50, -てくる in about 45 and -てくれる in about 30. Each ending is listed by its dictionary form, the -て of a helping verb in both its spellings (て, で).
 */
import { field, type LinderaPiece } from './lindera';

/** A -て form and the helping verb after it, by the helping verb's dictionary form. */
const AFTER_TE: Record<string, string> = {
  いる: 'is doing; has done (and still is)',
  おる: 'is doing (humble)',
  参る: 'will go on doing; is doing (humble)',
  まいる: 'will go on doing; is doing (humble)',
  いく: 'goes on doing; (does and) goes',
  行く: 'goes on doing; (does and) goes',
  ゆく: 'goes on doing; (does and) goes',
  くる: 'comes to; has been doing; (does and) comes',
  来る: 'comes to; has been doing; (does and) comes',
  しまう: 'completely; ends up doing (often sadly)',
  あげる: 'does for someone',
  やる: 'does for someone',
  くれる: 'does for me, for us',
  くださる: 'please; kindly does for me',
  下さる: 'please; kindly does for me',
  いらっしゃる: 'is doing (respectful)',
  もらう: 'gets someone to do; has it done',
  もらえる: 'can get someone to do',
  貰う: 'gets someone to do; has it done',
  貰える: 'can get someone to do',
  いただく: 'gets someone to do (humble)',
  頂く: 'gets someone to do (humble)',
  おく: 'does ahead of time; leaves as it is',
  置く: 'does ahead of time; leaves as it is',
  みる: 'tries doing',
  ある: 'has been done (and still is)',
  ほしい: 'wants someone to',
  欲しい: 'wants someone to',
  みせる: 'will (do) and show that one can; does to show others',
  見せる: 'will (do) and show that one can; does to show others',
};

/** An ending on its own, by its dictionary form (and, for a few, the form printed). */
const ALONE: Record<string, string> = {
  てる: 'is doing (spoken -ている)',
  とく: 'does ahead of time (spoken -ておく)',
  ちゃう: 'completely; ends up doing (spoken -てしまう)',
  じゃう: 'completely; ends up doing (spoken -でしまう)',
  ちまう: 'completely; ends up doing (spoken -てしまう)',
  やがる: '(rude, scornful) has the nerve to (do)',
  かねる: 'can hardly; (with ない) might well',
  たまう: 'do it, will you (an order, in older speech)',
  て: 'and (then); and so',
  た: 'past',
  たら: 'if; when',
  ない: 'not',
  ないで: "please don't (忘れないで: please don't forget); without doing",
  ぬ: 'not',
  ん: 'not',
  ず: 'not; without doing',
  ます: 'polite',
  です: 'polite',
  たい: 'want to',
  たがる: 'wants to (said of someone else)',
  れる: 'is done (to); can; (polite) does; comes to feel',
  られる: 'is done (to); can; (polite) does; comes to feel',
  させられる: 'is made to (do)',
  せる: 'makes or lets someone do',
  させる: 'makes or lets someone do',
  う: "let's; will; try to",
  よう: "let's; will; try to",
  まい: 'will not; surely not',
  べからず: 'must not',
  ば: 'if',
  だろう: 'probably; I suppose',
  なさい: 'do it (order)',
  なさる: 'do it (an order); (respectful) does',
  べし: 'should',
  そう: 'looks; seems',
  らしい: 'seems; I hear',
};

/**
 * Verbs and adjectives that, as the second half of a compound, work as endings (受けやすい, し過ぎる, 読み始めた): the
 * row says what they add, as it does for -ている.
 */
const AS_ENDING: Record<string, string> = {
  やすい: 'easy to; tends to',
  にくい: 'hard to',
  づらい: 'hard to',
  がたい: 'hard to; can hardly',
  すぎる: 'too much; over-',
  過ぎる: 'too much; over-',
  始める: 'starts to',
  はじめる: 'starts to',
  出す: 'starts to (suddenly); (does) out',
  だす: 'starts to (suddenly); (does) out',
  続ける: 'keeps on doing',
  つづける: 'keeps on doing',
  終わる: 'finishes doing',
  終える: 'finishes doing',
  合う: 'each other; together',
  あう: 'each other; together',
  直す: 'does again',
  なおす: 'does again',
  なさる: 'do it (an order); (respectful) does',
  得る: 'can, is possible',
  かねる: 'can hardly; (with ない) might well',
  抜く: 'to the very end, all the way',
  込む: 'into; thoroughly',
  そびれる: 'misses the chance to',
  まくる: 'again and again, like crazy',
  かける: 'half done; about to; starts to',
  掛ける: 'half done; about to; starts to',
  こなす: 'handles with skill',
  おおせる: 'manages to do it to the end',
  果せる: 'manages to do it to the end',
  切る: 'completely, to the end',
  きる: 'completely, to the end',
  損なう: 'fails to; misses the chance to',
  そこなう: 'fails to; misses the chance to',
  忘れる: 'forgets to',
};

/** Whether the second half of a compound works as an ending (やすい in 受けやすい). */
export function isEndingVerb(piece: LinderaPiece): boolean {
  return AS_ENDING[field(piece, 6) ?? ''] !== undefined;
}

/** The parts of a printed word's grammar and what each adds, for the word panel's row under the word. */
export interface JapaneseEnding {
  form: string;
  meaning: string;
}

const isTe = (piece: LinderaPiece): boolean => field(piece, 0) === '助詞' && (piece.surface === 'て' || piece.surface === 'で');

/** Whether the piece is the past ending, printed た, or だ after ん and い (読んだ, 泳いだ), where IPADIC gives だ as its form. */
const isPast = (piece: LinderaPiece): boolean => field(piece, 6) === 'た' || field(piece, 4) === '特殊・タ';

/** Whether a う after this piece is a guess ("probably"), not "let's": after だ, です, た, or an adjective's -かろ. */
function isGuessBefore(piece: LinderaPiece): boolean {
  const base = field(piece, 6) ?? '';
  if (/^(だ|です|た)$/u.test(base)) return true;
  return piece.surface.endsWith('かろ') && (field(piece, 0) === '形容詞' || base === 'ない');
}

/**
 * The endings after a verb's or adjective's own pieces, as "form/JA" (〜ている/JA): the pieces after `from` that
 * inflect it, grouped as the reader knows them (a -て form and its helping verb are one: -ている).
 */
export function japaneseEndings(pieces: readonly LinderaPiece[], from: number): string[] {
  const out: string[] = [];
  for (let i = from; i < pieces.length; i++) {
    const piece = pieces[i]!;
    const next = pieces[i + 1];
    const base = field(piece, 6) ?? piece.surface;
    if (isTe(piece) && next && AFTER_TE[field(next, 6) ?? '']) {
      out.push(`${piece.surface}${field(next, 6)}/JA`);
      i++;
      continue;
    }
    // A -て form at the end of the word joins it to what comes next (飲んで新聞を読む, 高くて重い).
    if (isTe(piece) && !next) {
      // 忘れないで is "don't forget" or "without forgetting", not "not" and "and then".
      if (piece.surface === 'で' && out.at(-1) === 'ない/JA') out[out.length - 1] = 'ないで/JA';
      else out.push('て/JA');
      continue;
    }
    // た in its conditional form is たら (行ったら): "if, when"; ぬ printed ず (知らず) is "without".
    if (isPast(piece)) out.push(/^[ただ]ら$/u.test(piece.surface) ? 'たら/JA' : 'た/JA');
    else if (base === 'べし' && piece.surface === 'べから' && next?.surface === 'ず') {
      out.push('べからず/JA');
      i++;
    } else if (/^(せる|させる|す|さす)$/u.test(base) && /^(れる|られる)$/u.test(field(next ?? piece, 6) ?? '') && next) {
      // A causative and a passive together (飲まされた, 驚かされた) say "is made to", not "makes" and "is done to".
      out.push('させられる/JA');
      i++;
    } else if (base === 'ぬ' && piece.surface === 'ず') out.push('ず/JA');
    // The volitional is shown as the reader knows it, -よう (確かめよう, 行こう), whichever of う and よう is printed.
    // After だ or です it is a guess: だろう, でしょう "probably".
    // So it is after a past (乗ったろう) or an adjective's -かろ (よかろう, なかろう): "probably".
    else if (base === 'う' && isGuessBefore(pieces[i - 1]!)) {
      if (out.at(-1) === 'です/JA') out.pop();
      out.push('だろう/JA');
    } else if (base === 'う') out.push('よう/JA');
    // でした after ません is the past of the polite "not", which -ます and -た already say (わかりませんでした).
    else if (base === 'です' && out.includes('ます/JA')) continue;
    else if (i === 1 && AS_ENDING[base]) out.push(`${base}/JA`);
    else if (ALONE[base] && field(piece, 0) !== '名詞') out.push(`${base}/JA`);
  }
  return out;
}

/** What one of japaneseEndings' pieces adds ("ている/JA": is doing). */
export function japaneseEndingMeaning(form: string): string | null {
  const te = /^[てで](.+)$/u.exec(form);
  if (te && AFTER_TE[te[1]!]) return AFTER_TE[te[1]!]!;
  return ALONE[form] ?? AS_ENDING[form] ?? null;
}
