import { opensSentence, printedAsNoun } from '../../../dictionary/casing';
import { isBookName } from '../../../text/book-names';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect } from 'preact/hooks';
import type { LookupResult } from '../../../types';
import { KNOWN } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { openCardInVocabulary } from '../../word-in-vocabulary';
import { showExpressionOfPressed, pressedWordSpan } from '../../pressed-word';
import { language, showsHanja, vocabularyVersion, type DefinitionPopup as DefinitionPopupState } from '../../state';
import { nameWholeRun, toggleName } from '../../word-mode';
import { definitionFound, guessName } from '../../name-guess';
import { clearGuessOutline, drawGuessOutline } from '../../../phrases/outline';
import { FixTab, Row as FixRow } from './FixTab';
import { BookWord } from '../BookPieces';
import { MeaningsView } from './MeaningsView';
import { entryOf, wordOfMeaning } from './senses';
import { followHere } from '../../context-word';
import { sentenceParts, sentenceWindow } from './sentence-window';
import { definitionsFromFix, fixOpensOn, wordTab } from '../../panel-state';
import { isPicked } from '../../picked-definition';
import { onlyRareSenses, translationFitsNoSense, translationKeepsName, translationKeepsWord } from '../../../dictionary/sense-fit';
import { expressionHere, expressionWords, patternEndHere, patternPiecesHere, slotWordsHere, type ExpressionOnPage } from '../../expression-here';
import { phraseId, phraseStore, phrasesVersion } from '../../../phrases/store';
import { patternNamed, patternWords } from '../../../phrases/grammar-patterns';
import type { ShownPattern } from './LowLine';
import { useExpressionForSentence } from '../../expression-meaning';
import { isPreposition, prepositionRange, saysPreposition } from '../../preposition-senses';
import { grammarWords } from '../../../phrases/grammar-words';
import { useSentenceTranslations, wordFromSentence } from '../../sentence-help';
import { targetLanguage } from '../../../translate/translator';
import { usePronominalLookup } from '../../pronominal-senses';
import { openPhrase } from '../../phrase-selection';
import { openChunk } from '../../open-word';
import { savedPhraseAround } from '../../marked-phrase';
import type { LowName, WordShown } from './LowLine';
import { useHeadFacts } from './use-head-facts';
import { joinedParticles } from '../../joined-particles';
import { lowRow, withParticles, useFamilyHanja, useHanjaToAsk, useWordParts } from './use-word-parts';
import { joinedRow, joinedSplit } from './joined-row';
import { useFormRow } from './use-form-row';
import { useVerbParts } from './VerbPartsLine';
import { useRememberedDefinition } from './use-remembered-definition';
import { isIgnoredHere } from '../../corrections';
import { wordLookedUp } from '../../translation-invite';
import { looksLikeName, lowFacts, ownSenseHere, panelSenses, unusualReading } from './panel-senses';

/**
 * The panel's body: the low line (LP2), or in the Fix step the Fix list and the definitions or the note it opened.
 */
export function WordPanelBody(props: {
  popup: DefinitionPopupState;
  result: LookupResult | null;
  onResize(): void;
  /** Just before the sentence's translation opens (see LowActions). */
  onHold?: (hasNewFoot?: boolean) => void;
  /** The low view: whether its definition is covered, what its buttons do, and how it is drawn. Null in the Fix step. */
  low: { covered: boolean; onShow(): void; onFix(): void; draw(shown: WordShown): JSX.Element } | null;
  /** The Fix step, around what is opened in it. */
  drawFix(opened: JSX.Element): JSX.Element;
}) {
  const { popup, result, onResize, onHold, low, drawFix } = props;
  const lang = language.value;
  const entry = entryOf(result);
  const span = pressedWordSpan();
  const shownWindow = span ? sentenceWindow(span, lang) : null;
  // The sentence, translated where this device can without asking, picks the sense and stands in for a missing entry.
  const around = span ? sentenceParts(span, lang) : null;
  const translations = useSentenceTranslations(around, lang);
  // Without the translation on this device, the next chapter end offers it once (translation-invite.ts).
  useEffect(() => void wordLookedUp(lang), [lang, popup.word]);
  usePronominalLookup(around, lang, entry);
  // A machine-translated expression definition gives way to how the sentence's translation reads the expression.
  // Also for a word printed in another form than it is saved under (ならない, saved as なる): a grammar pattern's own
  // words are often such forms.
  const expression = useExpressionForSentence(expressionHere(span, lang), around?.sentence ?? null, lang);
  const { senses, here, chosen: senseChosen } = panelSenses(popup, result, around, expression);
  // A level pressed here goes to the word whose definition the panel shows (context-word.ts): its dictionary form, or
  // the word itself when the definition is its own ("una mata", a shrub, not a form of matar). Under an expression's
  // definition it goes to its usual word: an expression's level is a phrase's, kept when it is saved as one.
  const shown = senses[here] ?? null;
  const inExpression = shown?.expression === true && expression !== null;
  const vocabularyNow = vocabularyVersion.value;
  const onPage = {
    language: lang,
    word: popup.word,
    lookedUp: popup.lookup ?? popup.word,
    usual: vocabulary.levelWord(lang, popup.word),
    marked: vocabulary.level(lang, popup.word) !== 0,
  };
  const chosen = popup.printed === undefined && !inExpression ? wordOfMeaning(entry, onPage, shown) : null;
  // The expression's words wear a dashed outline on the page while its meaning shows, as a guessed name's do.
  // Before the sheet is measured, which keeps the whole expression clear above it (see pressedExpressionRect).
  useLayoutEffect(() => {
    if (!inExpression) return;
    showExpressionOfPressed(expressionWords(expression));
    return () => showExpressionOfPressed(null);
  }, [inExpression, expression?.firstSpan, expression?.lastSpan]);
  useEffect(() => {
    if (!inExpression || !low) return;
    drawGuessOutline(expression.firstSpan, expression.lastSpan);
    return clearGuessOutline;
  }, [inExpression, expression?.firstSpan, expression?.lastSpan, low !== null]);
  // Before the panel is painted, so that the first level the reader can press there goes to the right word.
  useLayoutEffect(() => {
    void vocabularyNow;
    followHere(lang, span, chosen);
  }, [lang, span, chosen, vocabularyNow]);
  useEffect(() => () => followHere(lang, null, null), [lang]);
  // Inside an expression the line still says what the word itself means.
  const own = inExpression ? ownSenseHere(popup, result, around) : { sense: shown, chosen: senseChosen };
  const picked = isPicked(lang, popup.word, own.sense?.text);
  const printed = popup.printed ?? popup.context?.printed.trim() ?? popup.word;
  // Whatever kept the dictionary from giving a definition, the sentence translation stands in where there is one.
  // So does it where every definition is one hardly used now and the translation's word for it fits none (través
  // outside "a través de": "(uncommon) bend, turn").
  // A preposition outside an expression means what the words around it make it mean ("venter på": waiting for), so
  // the translation's word for it stands in whenever it fits none of its senses and can be a preposition's meaning, and
  // with no translation to choose, its usual senses show side by side instead of one as if it were certain
  // (preposition-senses.ts).
  const preposition = !inExpression && !picked && entry !== null && isPreposition(lang, popup.word, senses);
  const fitsNone = !inExpression && !picked && entry !== null && (preposition ? saysPreposition(wordFromSentence(translations, printed), targetLanguage(lang)) : onlyRareSenses([...entry.definitions, ...(entry.lemmaDefinitions ?? [])])) && translationFitsNoSense(senses, translations);
  const range = preposition && !senseChosen ? prepositionRange(senses) : null;
  // The translation keeps the word as printed and none of its senses fits there: a name, which the line offers as one
  // in place of a dictionary sense that cannot be meant (round 9: Baba is not "drool"). The senses stay on the Meanings tab.
  // Only where the dictionary answered with the word in lower case (a capitalised page such as Marco's says more), and
  // inside a sentence unless the book shows it is a name (Spanish "Hala," opening a sentence is come on). Never a
  // grammar word, which at most opens a name of several words (Dutch "De Post": De is still "the").
  const lowerPage = entry !== null && entry.word.charAt(0) === entry.word.charAt(0).toLowerCase() && !grammarWords(lang)(popup.word);
  const inside = isBookName(lang, printed) || (popup.context !== undefined && !opensSentence(popup.context.before));
  // So is a capitalised word the dictionary knows only as two words written together: the English singer Peniston is not
  // "penis + clay". Of 1,202 German words kept so in 14,612 translated sentences, 1,082 were names (24 Dec 2026).
  const keptWhole = entry === null && senses.length > 0 && !inExpression && translationKeepsWord(printed, translations);
  const keptAlone = lowerPage && inside && !inExpression && !picked && translationKeepsName(printed, senses, translations);
  const keptName = keptAlone || (keptWhole && looksLikeName(lang, popup, printed));
  // Never for a name: the translation's words around a name are not its definition ("Thuli has short", round 9).
  const machine = result !== null && (senses.length === 0 || fitsNone || keptWhole) && !keptName && !looksLikeName(lang, popup, printed) ? (keptWhole ? printed : wordFromSentence(translations, printed)) : null;
  // A picked one too: the dictionary may not have it (頭 as a counter is HiLight's own), and Vocabulary then has it from here.
  const remembers = own.sense !== null && !keptName && machine === null && range === null;
  useRememberedDefinition(lang, popup.word, around?.sentence ?? null, remembers ? { text: own.sense!.text, settled: own.chosen, reading: unusualReading(popup) } : null);
  const name = useLineName(popup, span, low ? result : null, keptName || keptWhole ? false : senses.length > 0 || definitionFound(result));
  // The low line's head facts (WP4), from the page of the dictionary form as the dictionary spells it (German nouns keep
  // their capital). Asked for here, before the branches, so that the hooks run in the same order every time.
  const lowSense = low ? (senses[here] ?? null) : null;
  const lowBase = low ? lowFacts(popup, result, lowSense).base : undefined;
  // Until the dictionary answers, the word as shown stands in, so that the tables on the device can give its article at once.
  // A capital that may only open the sentence is no sign of a noun, but only while the word is looked up: a noun without a definition has its article.
  const mayOnlyOpen = result === null && opensSentence(popup.context?.before ?? '');
  const lowGuess = low && !result?.ok && printedAsNoun(lang, printed, mayOnlyOpen) ? (lowBase ?? popup.lookup ?? popup.word) : null;
  // A word shown as a name takes no article (17 Dec 2026: "la Ximena"), whatever class the dictionary gives its page.
  const shownAsName = name?.kind === 'name' || keptName || popup.properNoun === true;
  const head = useHeadFacts(lang, low && result?.ok ? (lowBase ?? entry?.word ?? null) : null, lowSense?.partOfSpeech || null, lowGuess, shownAsName);
  // The parts row (WP1): not for a word the reader knows, whose parts they need no help with.
  // Neither waits for the dictionary: the family file is on the device (walkthrough, root cause 2).
  const takenApart = low && vocabulary.level(lang, popup.word) !== KNOWN ? (lowBase ?? entry?.word ?? popup.word) : null;
  const wordParts = useWordParts(lang, takenApart);
  const verbParts = useVerbParts(lang, takenApart);
  // A verb in another form says what the form adds, as Japanese and Korean endings do (word panel family round, 17 Dec):
  // only where the word has no row of its own, and only on the word's own line, not an expression's.
  // A word with other words written onto it names them (joined-row.ts); its own form is read without them.
  const split = low && !inExpression ? joinedSplit(lang, printed, entry?.word ?? null, lowBase ?? entry?.word ?? null, lowSense?.partOfSpeech ?? null, popup.context?.after) : null;
  const formRow = useFormRow(lang, low && !inExpression ? (split?.core ?? printed) : null, low && !inExpression ? (lowBase ?? null) : null, entry, popup.context, lowSense);
  // A Japanese verb whose end is a pattern's names the pattern in that row: 変えなければ, "must", not 〜ない + 〜ば.
  const ownRow = split ? joinedRow(split, formRow) : (lowRow(wordParts, span, inExpression ? null : patternEndHere(span, lang), lowSense?.partOfSpeech || null) ?? formRow);
  const parts = low && !inExpression ? withParticles(ownRow, joinedParticles(span, lang).map(({ part }) => part)) : ownRow;
  // A word's hanja from the Korean family file when its dictionary page gave none, so that every word shows them alike (root cause 6).
  const fileHanja = useFamilyHanja(lang, low ? (lowBase ?? entry?.word ?? popup.word) : null);
  const headword = lowBase ?? entry?.word ?? popup.word;
  const hanjaToAsk = useHanjaToAsk(lang, low ? headword : null);
  if (low) {
    void phrasesVersion.value;
    const marked = savedPhraseAround(span, lang);
    const sense = marked && inExpression ? own.sense : keptName ? null : range !== null ? { text: range, partOfSpeech: senses[here]?.partOfSpeech ?? '' } : (senses[here] ?? null);
    // A word's two dictionary forms are chosen on the Fix screen only, never on the line (Ane, 10 Dec).
    const facts = lowFacts(popup, result, sense);
    return low.draw({
      word: popup.joined ?? printed,
      lang,
      facts: { ...facts, ...head, after: verbParts ? null : head.after, hanja: shownHanja(popup.hanja, head.hanja ?? fileHanja) },
      result,
      sense: machine ? null : sense,
      ownSense: inExpression ? own.sense : null,
      marked: marked && span && { ...marked, onOpen: () => void openChunk(span, { fromItsCard: true }) },
      machine,
      expression: inExpression ? { text: expression.text, printed: expression.printed, definition: expression.definition, slots: slotWordsHere(expression, lang), pattern: shownPattern(expression, lang), onShow: () => showWholePhrase(expression) } : null,
      covered: low.covered,
      onShow: low.onShow,
      onVocabulary: openCardInVocabulary,
      name,
      actions: { say: printed, sentence: shownWindow?.sentence ?? null, onFix: low.onFix, onResize, onHold, lists: { lang, item: vocabulary.levelWord(lang, popup.word) } },
      parts,
      verbParts,
      senses,
      asksHanja: hanjaToAsk ? { word: headword, hanja: hanjaToAsk } : null,
    });
  }
  switch (wordTab.value) {
    case 'meanings':
      return drawFix(
        <MeaningsView
          word={popup.word}
          entry={entry}
          result={result}
          senses={senses}
          here={here}
          glossSource={popup.glossSource}
          note={
            !entry && popup.partEntries?.length ? (
              <>
                There is no dictionary entry for “<BookWord word={printed} lang={language.value} />” as a whole. Here are its parts:
              </>
            ) : undefined
          }
          after={definitionsFromFix.value ? <LookUpAnother lemma={entry?.lemma ?? popup.word} /> : undefined}
        />,
      );
    default:
      return drawFix(<FixTab key={`${popup.anchor.left},${popup.anchor.top}`} popup={popup} entry={entry} />);
  }
}

/**
 * What the word's line offers about names (NM2, NM3, NM5), and the dashed outline on the page around a guessed name of
 * several words while it is offered. Null while `result` is null: the line is not shown.
 */
function useLineName(popup: DefinitionPopupState, span: HTMLElement | null, result: LookupResult | null, hasDefinition: boolean | null): LowName | null {
  const lang = language.value;
  const context = popup.context;
  const shown = result !== null && context !== undefined;
  const taken = shown && isIgnoredHere(lang, context.printed, popup.word);
  const guess = shown && !taken ? guessName(span, lang, hasDefinition) : null;
  const run = guess?.kind === 'run' ? guess : null;
  useEffect(() => {
    if (!run) return;
    drawGuessOutline(run.first, run.last);
    return clearGuessOutline;
  }, [run?.first, run?.last]);
  if (taken) return { kind: 'name', onTakeBack: toggleName };
  if (run) return { kind: 'run', text: run.text, onName: () => nameWholeRun(run.text) };
  return guess ? { kind: 'word', onName: toggleName } : null;
}

/**
 * The hanja beside a Korean word: those of the sense the analyser picked (면 面 "side"), where the dictionary page
 * puts a look-alike first (綿 "cotton"); else the page's. Only for a reader who reads hanja (WP2).
 */
function shownHanja(picked: string | undefined, page: string | null): string | null {
  return picked && showsHanja.value === true ? picked : page;
}

/**
 * Under the definitions Fix opened: when none fits, the word may be looked up as the wrong dictionary word (contaba as
 * something other than contar). One way in to correcting a definition (Ane, 10 Dec).
 */
function LookUpAnother({ lemma }: { lemma: string }) {
  return (
    <FixRow
      icon="search"
      title="If no definition fits, look it up as another word"
      line={`Now looked up as ${lemma}`}
      lineWords={[lemma]}
      onClick={() => {
        fixOpensOn.value = 'form';
        wordTab.value = 'fix';
      }}
    />
  );
}

/** Show the whole phrase the open word is part of, in its sheet; W pressed there goes back to the word (popup-keys.ts). */
function showWholePhrase(expression: ExpressionOnPage): void {
  const from = pressedWordSpan();
  openPhrase(expression.firstSpan, expression.lastSpan, { ...(expression.pattern && { grammar: expression.pattern }), ...(from && { shownFrom: from }) });
}

/**
 * A grammar pattern the word is read inside, for its card (pattern panel round, 17 Dec 2026): its pieces on the page,
 * its definition and the level it is saved with, which its own words wear. Null for a fixed expression, or where the
 * pattern is not found in its words.
 */
function shownPattern(expression: ExpressionOnPage, lang: string): ShownPattern | null {
  const pattern = expression.pattern ? patternNamed(lang, expression.pattern) : null;
  if (!pattern) return null;
  const pieces = patternPiecesHere(expression, lang);
  if (pieces.length === 0) return null;
  void phrasesVersion.value;
  const saved = phraseStore.get(lang, phraseId(patternWords(pattern)));
  return { name: pattern.shown, pieces, definition: expression.definition, level: saved?.level ?? null };
}
