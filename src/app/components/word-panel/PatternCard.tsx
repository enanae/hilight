/**
 * A grammar pattern as it is used in one sentence (pattern panel round, 17 Dec 2026): its own words with the words it
 * is built around here in their gap, 趁 [河馬從水裡出來吃草] 的時候, and under them its definition with the gap filled
 * in by their translation, "while [the hippo comes out of the water to eat grass]". It takes the place of a row for each
 * word in the gap, which 12 of 17 simulated readers put last: word by word, "acabar de" reads "finished of".
 *
 * In a word's panel the card is the button that opens the pattern, and its own words wear the pattern's level once it
 * is saved, so the reader sees what it opens. In the pattern's own panel it heads the panel, and is no button.
 */
import { ACTION_KEYS } from '../../action-keys';
import { useEffect, useState } from 'preact/hooks';
import type { Level } from '../../../types';
import { knownWordTranslation, translateWord, translationSupport } from '../../../translate/translator';
import { withoutSimpleEnglish } from '../../../dictionary/simple-english';
import { primaryLanguage } from '../../../text/word-key';
import { lookupWord } from '../../../dictionary/lookup';
import { peekDefinition } from '../../../dictionary/definition-memory';
import { withoutLooseEnds } from '../../../phrases/gap-english';
import { asFilling, isVerbDefinition, fillDefinition, inDefinition, unfilledDefinition, type FilledDefinition, type FilledPart, type FillingKind } from '../../../phrases/pattern-filling';
import type { GapPiece, PatternPiece, SlotWord } from '../../expression-here';
import { LevelMark } from '../LevelMark';
import { HanReading } from '../HanReading';
import { Icon } from '../Icon';
import { shortGloss } from '../vocab/meaning';
import { useWordTypes } from '../../../dictionary/word-types';
import { glossSenses, meaningParts } from './senses';

export function PatternCard(props: {
  /** The pattern as the dictionary writes it: "tratar de + infinitive", 〜なければならない. */
  name: string;
  pieces: readonly PatternPiece[];
  definition: string;
  lang: string;
  /** The saved pattern's level, worn by its own words; null while it is not saved. */
  level: Level | null;
  /** Opens the pattern's own panel; absent in that panel. */
  onOpen?: () => void;
  /** The id that names the panel, on the pattern's words, in the pattern's own panel. */
  nameId?: string;
  /** In a word's panel, the word tapped: marked among the card's own words, so the reader sees where it stands. */
  tapped?: string;
}) {
  const { name, pieces, definition, lang, level, onOpen, nameId, tapped } = props;
  // The tapped word's first place among the own words, which the card marks (word panel family round, 17 Dec).
  const mark = tapped ? pieces.findIndex((piece) => !isGap(piece) && piece.own.includes(tapped)) : -1;
  // The dictionary's name where the page's words do not already say it: "tratar de + infinitive" for "tratando de",
  // 〜なければならない for なりませんでした; not 趁……的時候 for 趁 and 的時候.
  const named = sameWords(name, pieces) ? null : name;
  const gaps = pieces.filter(isGap);
  const fillings = useFillings(gaps, lang);
  const filled = fillings.reduce<FilledDefinition | null>((found, { words, kinds }) => found ?? fillDefinition(definition, words, kinds), null) ?? unfilledDefinition(definition);
  const body = (
    <span class="pattern-card-body">
      <span id={named ? undefined : nameId} class="pattern-card-words book-lang" lang={lang} dir="auto">
        {pieces.map((piece, i) =>
          isGap(piece) ? (
            <span key={i} class="pattern-card-gap">
              {piece.gap}
            </span>
          ) : level !== null ? (
            <LevelMark key={i} level={level} class="pattern-card-own">
              <OwnWords text={piece.own} tapped={i === mark ? tapped : undefined} lang={lang} />
            </LevelMark>
          ) : (
            <span key={i} class="pattern-card-own">
              <OwnWords text={piece.own} tapped={i === mark ? tapped : undefined} lang={lang} />
            </span>
          ),
        )}
      </span>
      <span class="pattern-card-definition" dir="auto">
        {filled.parts.map((part, i) => <Part key={i} part={part} />)}
      </span>
      {(named || filled.rest) && (
        <span class="pattern-card-rest">
          {named && (
            <span id={nameId} class="pattern-card-name book-lang" lang={lang}>
              {named}
            </span>
          )}
          {named && filled.rest && ' · '}
          {filled.rest}
        </span>
      )}
    </span>
  );
  if (!onOpen) return <div class="pattern-card pattern-card-head">{body}</div>;
  return (
    <button
      type="button"
      class="panel-button pattern-card"
      title={`Show the whole phrase (${ACTION_KEYS.wholePhrase})`}
      aria-keyshortcuts={ACTION_KEYS.wholePhrase}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
    >
      {body}
      {/* Its key beside the arrow, where a keyboard is likely (key chips hide on touch screens): the card has no words of
          its own to say that W opens it (Ane, 18 Dec). */}
      <kbd class="key-chip pattern-card-key" aria-hidden="true">
        {ACTION_KEYS.wholePhrase}
      </kbd>
      <Icon name="chevron-right" size={18} class="pattern-card-chevron" />
    </button>
  );
}

/** A piece's own words, with the tapped word among them marked, and their pinyin over them in Chinese. */
function OwnWords({ text, tapped, lang }: { text: string; tapped: string | undefined; lang: string }) {
  const at = tapped ? text.indexOf(tapped) : -1;
  if (!tapped || at < 0) return <HanReading text={text} lang={lang} />;
  return (
    <HanReading text={text} lang={lang}>
      {text.slice(0, at)}
      <span class="pattern-card-tapped">{tapped}</span>
      {text.slice(at + tapped.length)}
    </HanReading>
  );
}

function Part({ part }: { part: FilledPart }) {
  return 'gap' in part ? <span class="pattern-card-gap pattern-card-gap-filled">{part.gap}</span> : <>{part.text}</>;
}

const isGap = (piece: PatternPiece): piece is GapPiece => 'gap' in piece;

/** Whether the pattern's name is just its own words on the page, with its gaps and dashes left out (趁……的時候). */
function sameWords(name: string, pieces: readonly PatternPiece[]): boolean {
  const bare = (text: string) => text.replace(/[…〜~\-\s]/gu, '').toLocaleLowerCase();
  return bare(name) === bare(pieces.filter((piece) => !isGap(piece)).map((piece) => ('own' in piece ? piece.own : '')).join(''));
}

/** The language the patterns' definitions are written in, whatever the reader's own. */
const DEFINED_IN = 'en';

/** Words for every gap of a pattern, and what kind each is. */
interface Fillings {
  words: string[];
  kinds: FillingKind[];
}

/**
 * What may fill the gaps, the best first: their part of the sentence's translation, where this device translates
 * without a download or a question and the words stand together in it; then, for a gap of one word, that word's own
 * short definition. None while a gap has neither.
 */
function useFillings(gaps: readonly GapPiece[], lang: string): Fillings[] {
  const inEnglish = primaryLanguage(lang) === DEFINED_IN;
  const key = gaps.map((gap) => `${gap.before}\u0000${gap.gap}\u0000${gap.after}`).join('\u0001');
  useEffect(() => {
    if (inEnglish) return;
    let live = true;
    void translationSupport(lang, DEFINED_IN).then((support) => {
      if (!live || support !== 'ready') return;
      for (const gap of gaps) void translateWord(gap.before, gap.gap, gap.after, lang, DEFINED_IN).catch(() => {});
    });
    return () => void (live = false);
  }, [key, lang, inEnglish]);
  const lone = gaps.length === 1 && gaps[0]!.slots.length === 1 ? gaps[0]!.slots[0]! : null;
  const loneDefinition = useSlotDefinition(lang, lone);
  // A book read in its own language: the gap's own words already are in it ("is … now", around trying: "trying").
  if (inEnglish) return [{ words: gaps.map((gap) => gap.gap), kinds: gaps.map(() => 'page') }];
  const translated = gaps.map((gap) => {
    const known = knownWordTranslation(gap.before, gap.gap, gap.after, lang, DEFINED_IN);
    return known?.run ? withoutLooseEnds(inDefinition(known.run, known.sentence)) : '';
  });
  return [
    { words: translated, kinds: gaps.map(() => 'words') },
    ...(lone ? [{ words: [loneDefinition.text], kinds: [loneDefinition.verb ? ('verb' as const) : ('words' as const)] }] : []),
  ];
}

/**
 * A gap word's short definition: the analyser's own first, as on its own line, then the dictionary's; '' until found.
 * Not one in simple words, often a whole sentence ("If you make something, you create it").
 * `verb` when it is a verb's ("to go"), which takes the form its place asks for ("is going").
 */
function useSlotDefinition(lang: string, slot: SlotWord | null): { text: string; verb: boolean } {
  const own = slot ? glossSenses(slot.gloss)[0] : undefined;
  const word = slot && !own ? (slot.lookup ?? slot.word) : null;
  const [entry, setEntry] = useState(() => (word ? peekDefinition(lang, word) : null));
  useEffect(() => {
    if (!word) return;
    const controller = new AbortController();
    void lookupWord(lang, word, { signal: controller.signal }).then((found) => controller.signal.aborted || setEntry(found.ok ? found.entry : null));
    return () => controller.abort();
  }, [lang, word]);
  const types = useWordTypes(lang);
  const definition = own ? meaningParts(own.text).gloss : entry ? shortGloss(withoutSimpleEnglish(entry), { language: lang, word: slot!.word }, types) : '';
  return { text: asFilling(definition), verb: isVerbDefinition(definition) };
}
