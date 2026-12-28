/**
 * What a practice step asks, shown with one of the reader's own words (R21 C, the pick: "a tiny card with your own word
 * shows what each asks"), under the steps of Practice settings: a small practice card in place of a sentence that
 * would explain the step.
 *
 * - Recognise: the word in a few words of its sentence, and three meanings, the right one filled green.
 * - Remember: the word in its sentence, and Show the definition.
 * - Choose: the sentence with a gap, the meaning small under it, and three words, the right one filled green.
 * - Produce: the meaning, the sentence with a gap, and Show the word.
 *
 * The answers, the gap and the buttons wear the practice card's own classes, only smaller here
 * (settings-details.css), so they follow the card.
 *
 * The word is one of the reader's saved words whose definition this device already has, at the level being chosen
 * where one is, and it wears its level's mark as in the book. A picture only: a screen reader has the step's name on
 * its cell, so the card is hidden from it. Nothing is shown while no saved word has a definition here yet.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { isDefinitionCached, peekDefinition } from '../../../dictionary/definition-memory';
import { shortMeaning } from '../../../practice/choices';
import { SHOW_THE_DEFINITION, SHOW_THE_WORD } from '../../../practice/show-labels';
import { CHOOSE, PRODUCE, RECOGNISE, REMEMBER, type Step } from '../../../practice/steps';
import { standsFor } from '../../../vocab/stands-for';
import { vocabulary } from '../../../vocab/vocabulary';
import { lookupWord } from '../../../dictionary/lookup';
import type { Level, WordLevel } from '../../../types';
import { cardSentence } from '../../card-sentence';
import { splitAtWord } from '../../sentence-help';
import { vocabularyVersion } from '../../state';
import { LevelMark } from '../LevelMark';
import type { FindSentence } from '../practice/card-parts';

/** How many saved words have their definitions read from this device to find a sample and two others. */
const READ = 24;
/** How many saved words are looked up when too few have a definition on this device. */
const LOOK_UP = 4;
/** Words of the sentence kept on each side of the word. */
const AROUND = 2;

interface Sample {
  word: string;
  level: Level;
  meaning: string;
}

/** The saved words in the order a sample is taken from them: the level's own first, then the others. */
function orderedWords(lang: string, level: Level): WordLevel[] {
  const saved = vocabulary.saved(lang);
  return [...saved.filter((s) => s.level === level), ...saved.filter((s) => s.level !== level)];
}

/** The saved words with a definition on this device (or looked up here): the level's own first, then the others. */
function samplesOf(lang: string, level: Level, looked: ReadonlyMap<string, string>): Sample[] {
  const found: Sample[] = [];
  for (const { word, level: at } of orderedWords(lang, level)) {
    const entry = peekDefinition(lang, word);
    const meaning = (entry && shortMeaning(entry, lang)) || looked.get(word);
    if (meaning && !found.some((f) => f.meaning === meaning)) found.push({ word, level: at, meaning });
    if (found.length === 3) break;
  }
  return found;
}

/** Two other saved words for Choose's answers, the sample's level first; they need no definition here. */
function otherWords(lang: string, sample: Sample): string[] {
  return orderedWords(lang, sample.level)
    .map((s) => s.word)
    .filter((w) => w !== sample.word && !/\s/.test(w))
    .slice(0, 2);
}

/** A few words either side of the word in its sentence: "una ___ pequeña". */
export function aroundWord(sentence: string, word: string, lang: string): { before: string; word: string; after: string } | null {
  const split = splitAtWord(sentence, lang, (key) => standsFor(key, word, lang));
  if (!split) return null;
  const spaced = /\s/.test(sentence);
  const before = spaced ? split.before.trimEnd().split(/\s+/).slice(-AROUND).join(' ') : [...split.before].slice(-4).join('');
  const after = spaced ? split.after.trimStart().split(/\s+/).slice(0, AROUND).join(' ') : [...split.after].slice(0, 4).join('');
  return { before: before && (spaced ? `${before} ` : before), word: split.word, after: after && (spaced ? ` ${after}` : after) };
}

export function StepSample({ lang, level, step, find = cardSentence }: { lang: string; level: Level; step: Step; find?: FindSentence }): JSX.Element | null {
  vocabularyVersion.value;
  const [looked, setLooked] = useState<ReadonlyMap<string, string>>(new Map());
  // The definitions of a few saved words read from this device once, so that peekDefinition finds them; where fewer
  // than three have one here, the first few are looked up, as a practice session would.
  useEffect(() => {
    let gone = false;
    const words = orderedWords(lang, level).slice(0, READ).map((s) => s.word);
    void Promise.all(words.map((w) => isDefinitionCached(lang, w).catch(() => false))).then(async () => {
      if (gone) return;
      const have = new Map<string, string>();
      setLooked(have);
      if (samplesOf(lang, level, have).length >= 3) return;
      for (const word of words.slice(0, LOOK_UP)) {
        const result = await lookupWord(lang, word, { background: true }).catch(() => null);
        if (gone) return;
        const meaning = result?.ok ? shortMeaning(result.entry, lang) : null;
        // The word's level may have moved to its dictionary form once the lookup found it.
        if (meaning) for (const key of [word, vocabulary.levelWord(lang, word)]) have.set(key, meaning);
      }
      setLooked(new Map(have));
    });
    return () => void (gone = true);
  }, [lang, level]);
  const samples = samplesOf(lang, level, looked);
  const sample = samples[0];
  const [sentence, setSentence] = useState<{ word: string; text: string | null } | null>(null);
  useEffect(() => {
    if (!sample) return;
    const controller = new AbortController();
    const show = (text: string | null) => controller.signal.aborted || setSentence({ word: sample.word, text });
    const result = find(sample.word, lang, controller.signal);
    if (result instanceof Promise) result.then(show, () => show(null));
    else show(result);
    return () => controller.abort();
  }, [sample?.word, lang, find]);
  if (!sample) return null;
  const around = sentence?.word === sample.word && sentence.text ? aroundWord(sentence.text, sample.word, lang) : null;
  const answer = around?.word ?? sample.word;
  const gap = <span class="practice-blank" />;
  const marked = (
    <LevelMark level={sample.level}>
      <span lang={lang}>{answer}</span>
    </LevelMark>
  );
  const line = (blank: boolean) => (
    <p class="step-sample-sentence book-lang" lang={lang} dir="auto">
      {around?.before}
      {blank ? gap : marked}
      {around?.after}
    </p>
  );
  const meaning = <p class="step-sample-meaning">{sample.meaning}</p>;
  const others = samples.slice(1);
  // The right answer second, as on a card where it is not always first.
  const three = (right: string, rest: string[], inBook: boolean) => {
    const all = rest.length > 0 ? [rest[0]!, right, ...rest.slice(1)] : [right];
    return (
      <div class={`practice-choices${inBook ? ' practice-choice-words' : ''}`} lang={inBook ? lang : undefined}>
        {all.map((choice) => (
          <span key={choice} class={`practice-choice${inBook ? ' book-lang' : ''}${choice === right ? ' right' : ''}`}>
            <span class="practice-choice-text">{choice}</span>
          </span>
        ))}
      </div>
    );
  };
  const showButton = (says: string) => <span class="btn-primary step-sample-show">{says}</span>;
  let body: JSX.Element;
  if (step === RECOGNISE) {
    body = (
      <>
        <div class="step-sample-front">{line(false)}</div>
        {three(sample.meaning, others.map((o) => o.meaning), false)}
      </>
    );
  } else if (step === REMEMBER) {
    body = (
      <>
        <div class="step-sample-front">{line(false)}</div>
        {showButton(SHOW_THE_DEFINITION)}
      </>
    );
  } else if (step === CHOOSE) {
    body = (
      <>
        <div class="step-sample-front">
          {line(true)}
          {meaning}
        </div>
        {three(answer, otherWords(lang, sample), true)}
      </>
    );
  } else {
    body = (
      <>
        <div class="step-sample-front">
          <p class="step-sample-asks">{sample.meaning}</p>
          {line(step === PRODUCE)}
        </div>
        {showButton(SHOW_THE_WORD)}
      </>
    );
  }
  return (
    <div class="step-sample" data-step={step} aria-hidden="true">
      {body}
    </div>
  );
}
