// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { frameTitle, type Opening } from '../src/app/opening';

const opening = (more: Partial<Opening>): Opening => ({ title: null, step: 'start', first: false, ...more });

describe('frameTitle: the frame names the same book as the page', () => {
  it('names the open book when nothing opens', () => {
    expect(frameTitle('El reloj de la montaña', null)).toBe('El reloj de la montaña');
  });

  it('names the book being opened over the open one, not the open one', () => {
    expect(frameTitle('El reloj de la montaña', opening({ title: '駅の地図' }))).toBe('駅の地図');
  });

  it("names the opening file by its name until its title is read", () => {
    expect(frameTitle('El reloj de la montaña', opening({ step: 'unpack', file: { name: 'eki', from: 'files', size: 1 } }))).toBe('eki');
  });

  it('names the book being restored when none is open', () => {
    expect(frameTitle(null, opening({ title: 'Niebla', first: true }))).toBe('Niebla');
  });

  it('names nothing when there is no book and none opening', () => {
    expect(frameTitle(undefined, null)).toBeNull();
  });
});
