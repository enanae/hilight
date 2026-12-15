// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { levelInMessage, undoLabel, wordAndState } from '../src/app/message-words';

describe('message words', () => {
  it('splits "Word: State"', () => {
    expect(wordAndState('hermana: Learning')).toEqual({ word: 'hermana', state: 'Learning', joiner: ': ' });
    expect(wordAndState('Note removed')).toBeNull();
  });

  it('splits a correction said as a sentence before what happened, and names it in the Undo', () => {
    expect(wordAndState('Albus Dumbledore is now one word')).toEqual({ word: 'Albus Dumbledore', state: 'is now one word', joiner: ' ' });
    expect(undoLabel('Albus is no longer ignored')).toBe('Undo Albus');
    expect(wordAndState('This book is no longer saved in the browser.')).toBeNull();
  });

  it('names what an Undo takes back', () => {
    expect(undoLabel('hermana: Learning')).toBe('Undo hermana');
    expect(undoLabel('Marked 164 words Known, 2 Learning kept.')).toBe('Undo 164 words');
    expect(undoLabel('Marked 1,164 words Known')).toBe('Undo 1,164 words');
    expect(undoLabel('Note removed')).toBe('Undo');
    expect(undoLabel('Sin decir nada a nadie: Learning')).toBe('Undo Sin decir…');
  });

  it('finds the level a message ends on', () => {
    expect(levelInMessage('hermana: Learning', DEFAULT_LEVELS)).toBe(1);
    expect(levelInMessage('Marked 164 words Known', DEFAULT_LEVELS)).toBe(2);
    expect(levelInMessage('Marked 163 words Known, 1 learning kept.', DEFAULT_LEVELS)).toBe(2);
    expect(levelInMessage('Rosa: Ignored', DEFAULT_LEVELS)).toBeNull();
  });
});
