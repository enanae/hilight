// @vitest-environment node
// The verbs a printed English word may be a form of: its table names one word for most spellings (25 Dec 2026).
import { describe, expect, it } from 'vitest';
import { verbFor, verbsOf } from '../src/phrases/english-verb-forms';

describe('the verbs an English word may be a form of', () => {
  it.each([
    ['took', 'take'],
    ['were', 'be'],
    ['lay', 'lie'],
    ['making', 'make'],
    ['lying', 'lie'],
    ['stopped', 'stop'],
    ['carried', 'carry'],
    ['goes', 'go'],
    ['looked', 'look'],
  ])('%s is a form of %s', (form, verb) => {
    expect(verbsOf(form)).toContain(verb);
  });

  it('is none for a word in no verb form, or one that is mostly a noun', () => {
    expect(verbsOf('table')).toEqual([]);
    expect(verbsOf('meeting')).toEqual([]);
  });

  it('reads back every form it makes', () => {
    for (const verb of ['take', 'give', 'stop', 'carry', 'sweep', 'swear']) {
      for (const place of ['does', 'doing', 'did', 'done'] as const) expect(verbsOf(verbFor(place, verb)), `${verb}, ${place}`).toContain(verb);
    }
  });
});
