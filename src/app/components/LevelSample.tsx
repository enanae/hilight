/** A level's sample as its button shows it: "Aa", or the book's own letters for another script, in the level's mark. */
import type { JSX } from 'preact';
import { levelSample } from '../../levels/sample';
import type { Level } from '../../types';
import { language } from '../state';
import { LevelMark } from './LevelMark';

export function LevelSample({ level }: { level: Level }): JSX.Element {
  const sample = levelSample(language.value);
  return (
    <LevelMark level={level} class="book-lang" lang={sample === 'Aa' ? undefined : language.value}>
      {sample}
    </LevelMark>
  );
}
