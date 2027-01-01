/**
 * The particles printed right after a Japanese word belong to it, as a Korean word's do (Ane, 1 Jan 2027): a press on
 * を of 本を opens 本, the two are marked as one on the page, and the word panel's row says what を adds.
 *
 * On the page the particle stays a word of its own without a level, since grammar patterns and saved phrases are read
 * word by word (〜てもいい, 本を読む). One that is part of a pattern, an expression or a saved phrase opens that instead.
 */
import { readingDescriptionOf } from '../languages/reading/all';
import type { WordPart } from '../families/word-parts';
import { chunkWordsAround } from '../phrases/chunks';
import { particleMeaning, type ReadWord } from '../text/japanese-particles';
import { blockWordsAt, type BlockWord, type BlockWords } from './block-words';
import { expressionHere } from './expression-here';

interface JoinedParticle {
  span: HTMLElement;
  part: WordPart;
}

const isGrammar = (word: BlockWord): boolean => word.spans[0]!.dataset.grammar !== undefined;

const readWord = ({ printed, spans: [span] }: BlockWord): ReadWord => ({ text: printed, wordClass: span!.dataset.class });

const joins = (language: string): boolean => readingDescriptionOf(language)?.wordPage?.particlesJoinTheWordBefore === 'yes';

/** The particles after the word at `index`, up to the first that is not explained here or is part of something larger. */
function particlesFrom({ words }: BlockWords, index: number, language: string): JoinedParticle[] {
  const joined: JoinedParticle[] = [];
  for (let at = index + 1; at < words.length; at++) {
    const [before, particle] = [words[at - 1]!, words[at]!];
    const span = particle.spans[0]!;
    if (!isGrammar(particle) || particle.start !== before.end) break;
    const meaning = particleMeaning(readWord(particle), readWord(before));
    if (!meaning || chunkWordsAround(span) || expressionHere(span, language)) break;
    joined.push({ span, part: { text: `〜${particle.printed}`, meaning } });
  }
  return joined;
}

/** The particles that belong to a word on the page, in order; none for a grammar word itself. */
export function joinedParticles(span: HTMLElement | null, language: string): JoinedParticle[] {
  if (!span || !joins(language)) return [];
  const block = blockWordsAt(span.firstChild);
  const index = block?.indexOf(span) ?? -1;
  return block && index >= 0 && !isGrammar(block.words[index]!) ? particlesFrom(block, index, language) : [];
}

/** The word that a particle on the page belongs to; null for any other word, and for a particle that stands alone. */
export function wordOfParticle(span: HTMLElement, language: string): HTMLElement | null {
  if (span.dataset.grammar === undefined || !joins(language)) return null;
  const block = blockWordsAt(span.firstChild);
  if (!block) return null;
  let index = block.indexOf(span);
  while (index >= 0 && isGrammar(block.words[index]!)) index--;
  const word = block.words[index]?.spans[0];
  return word && joinedParticles(word, language).some((particle) => particle.span === span) ? word : null;
}
