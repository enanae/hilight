/** The offer of a language pack under "No definition was found." in the word panel (interviews, 24 Dec 2026). */
import { cleanup, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import type { AnalyserState } from '../src/app/analyser-state';
import { PackOffer, packWouldHelp } from '../src/app/components/word-panel/PackOffer';
import { analyserStates } from '../src/app/state';

const packIs = (state: AnalyserState) => (analyserStates.value = { ko: state });

afterEach(() => {
  cleanup();
  analyserStates.value = {};
});

describe('the offer of the language pack', () => {
  it('is there while the pack is off, on its way, or could not be downloaded; not once it is in use', () => {
    packIs({ kind: 'off' });
    expect(packWouldHelp('ko')).toBe(true);
    packIs({ kind: 'loading', progress: 0.5 });
    expect(packWouldHelp('ko')).toBe(true);
    packIs({ kind: 'failed', reason: null });
    expect(packWouldHelp('ko')).toBe(true);
    packIs({ kind: 'on' });
    expect(packWouldHelp('ko')).toBe(false);
  });

  it('is never there for a language without a pack', () => {
    expect(packWouldHelp('es')).toBe(false);
  });

  it('has its Download button again after a download that failed', () => {
    packIs({ kind: 'failed', reason: null });
    render(<PackOffer lang="ko" />);
    expect(screen.getByRole('button', { name: /^Download \(\d+ MB\)$/ })).toBeTruthy();
  });
});
