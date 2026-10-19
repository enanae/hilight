/**
 * Domain: Centralized App State
 *
 * Tests that the state object has correct initial values and that
 * resetState() properly restores all fields to their defaults.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { state, resetState } from '../src/app-state.js';

beforeEach(() => {
  resetState();
});

describe('initial state', () => {
  it('has default language set to en', () => {
    expect(state.currentLanguage).toBe('en');
  });

  it('has null book lifecycle fields', () => {
    expect(state.currentBook).toBeNull();
    expect(state.currentRendition).toBeNull();
    expect(state.currentOnStatsUpdate).toBeNull();
  });

  it('has zero languageVersion', () => {
    expect(state.languageVersion).toBe(0);
  });

  it('has null cache fields', () => {
    expect(state.cachedBookWords).toBeNull();
    expect(state.cachedBookId).toBeNull();
    expect(state.cachedBookLang).toBeNull();
  });

  it('has popupActive set to false', () => {
    expect(state.popupActive).toBe(false);
  });
});

describe('resetState', () => {
  it('restores all fields after mutation', () => {
    // Mutate everything
    state.currentLanguage = 'fr';
    state.currentBook = { fake: true };
    state.currentRendition = { fake: true };
    state.currentOnStatsUpdate = () => {};
    state.languageVersion = 42;
    state.cachedBookWords = new Set(['word']);
    state.cachedBookId = 'cached-id';
    state.cachedBookLang = 'es';
    state.popupActive = true;

    resetState();

    // Verify all restored
    expect(state.currentLanguage).toBe('en');
    expect(state.currentBook).toBeNull();
    expect(state.currentRendition).toBeNull();
    expect(state.currentOnStatsUpdate).toBeNull();
    expect(state.languageVersion).toBe(0);
    expect(state.cachedBookWords).toBeNull();
    expect(state.cachedBookId).toBeNull();
    expect(state.cachedBookLang).toBeNull();
    expect(state.popupActive).toBe(false);
  });
});
