import { describe, expect, it } from 'vitest';
import { readableGloss } from '../src/text/cedict-wording';

describe('CC-CEDICT senses worded for a reader', () => {
  it('leaves out the notes that say nothing to a reader', () => {
    expect(readableGloss('(bound form) hand; (lit. and fig.) to strike; book (CL:本[ben3])')).toBe('hand; to strike; book');
  });

  it('puts a note after the sense it is about', () => {
    expect(readableGloss('(literary) to get')).toBe('to get (literary)');
  });

  it('keeps the reading at the start of a line', () => {
    expect(readableGloss('xíng\t(coll.) all right\nháng\trow')).toBe('xíng\tall right (coll.)\nháng\trow');
  });
});
