/**
 * What a fixed expression means in its sentence, where its dictionary definition is a machine translation of another
 * dictionary's explanation (Bokmålsordboka's, src/phrases/expressions.ts `machine`). Those come out wrong too often to
 * show as if certain: "den dag i dag" (to this day) was "yet", "i veien" (in the way) "in the road" (Ane, 11 Dec). The
 * sentence's own translation, with the expression's words marked, says how the engine read them there; that part is
 * used where it can be read and trusted (translate-phrase.ts phraseInSentence), the machine definition elsewhere.
 * Nothing is downloaded or asked: only a translation this device can already make.
 */
import { useEffect, useState } from 'preact/hooks';
import type { ExpressionAt } from '../phrases/expressions';
import { phraseInSentence } from '../phrases/translate-phrase';
import { targetLanguage, translationSupport } from '../translate/translator';

/** The expression's part of its sentence's translation, where it is machine-defined and that part can be read; else null. */
export async function expressionInItsSentence(expression: ExpressionAt, sentence: string | null, from: string): Promise<string | null> {
  if (!expression.machine || !sentence) return null;
  const to = targetLanguage(from);
  if ((await translationSupport(from, to)) !== 'ready') return null;
  return phraseInSentence(expression.printed, sentence, from, to).catch(() => null);
}

/** The expression with its definition read off its sentence's translation where that is better (see above). */
export async function expressionForSentence(expression: ExpressionAt, sentence: string | null, from: string): Promise<ExpressionAt> {
  const read = await expressionInItsSentence(expression, sentence, from);
  return read ? { ...expression, definition: read } : expression;
}

/** expressionForSentence for a screen: the expression as given at once, then as its sentence reads it once known. */
export function useExpressionForSentence<T extends ExpressionAt>(expression: T | null, sentence: string | null, from: string): T | null {
  const [read, setRead] = useState<{ key: string; definition: string } | null>(null);
  const key = expression ? `${from}\n${expression.printed}\n${sentence ?? ''}` : '';
  useEffect(() => {
    if (!expression?.machine) return;
    let live = true;
    void expressionInItsSentence(expression, sentence, from).then((definition) => live && definition && setRead({ key, definition }));
    return () => void (live = false);
  }, [key]);
  if (!expression) return null;
  return read && read.key === key ? { ...expression, definition: read.definition } : expression;
}
