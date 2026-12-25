import { describe, expect, it } from 'vitest';
import { startingInBaseForm } from '../src/dictionary/english-forms';

describe('the verb a translation starts with, in its dictionary form', () => {
  const VERBS: Record<string, string> = {
    planned: 'plan', walked: 'walk', filled: 'fill', passed: 'pass', carried: 'carry', lived: 'live', created: 'create', decided: 'decide',
    required: 'require', repaired: 'repair', raised: 'raise', changed: 'change', handled: 'handle', hoped: 'hope', named: 'name', looked: 'look',
    waited: 'wait', opened: 'open', answered: 'answer', treated: 'treat', avoided: 'avoid', used: 'use', forced: 'force', followed: 'follow',
    played: 'play', went: 'go', thought: 'think', going: 'go', making: 'make', running: 'run', eating: 'eat', studying: 'study', closed: 'close',
    wanted: 'want', helped: 'help', learned: 'learn', needed: 'need', tried: 'try', moved: 'move', stopped: 'stop', poured: 'pour', argued: 'argue',
  };
  it('is found for common verbs', () => {
    const read = Object.fromEntries(Object.keys(VERBS).map((form) => [form, startingInBaseForm(form)]));
    for (const [form, base] of Object.entries(VERBS)) expect.soft(read[form], form).toBe(base);
  });
  it('keeps the words after it, and leaves words that start with no form of a verb', () => {
    expect(startingInBaseForm('planned the trip')).toBe('plan the trip');
    for (const words of ['the house', 'red', 'thing', 'king', 'men', 'could', 'bed', 'spring', 'morning', 'nothing', 'something', 'evening']) expect(startingInBaseForm(words), words).toBe(words);
  });
});
