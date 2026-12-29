// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { undoneMessage, wordAndState } from '../src/app/message-words';

describe('undoneMessage (motion round 9)', () => {
  it('names the level a word went back to', () => {
    expect(undoneMessage('casa: Learning', 'Unknown')).toBe('casa: back to Unknown');
  });
  it('says the change was taken back when the old level is not known', () => {
    expect(undoneMessage('casa: Learning')).toBe('Undid Learning for casa.');
  });
  it('takes back a message about something else as a whole', () => {
    expect(undoneMessage('Marked 164 words Known.')).toBe('Taken back: Marked 164 words Known.');
  });
  it('is not taken for a message about a word called "Taken back"', () => {
    expect(wordAndState(undoneMessage('The phrase is no longer saved.'))).toBeNull();
  });
});
