import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript module of the tools, without types
import { entriesFromRun, mergeEntries, renderIndex } from '../tools/screen-library-index.mjs';
// @ts-expect-error: a plain JavaScript module of the browser tests, without types
import { statesUnaccountedFor } from '../e2e/screens-catalog.mjs';

const stampA = { commit: 'aaa1111', onMain: true, branch: 'main', shotAt: '2026-12-08T10:00:00.000Z', by: 'First thread' };
const stampB = { commit: 'bbb2222', onMain: false, branch: 'claude/x', shotAt: '2026-12-08T12:00:00.000Z', by: 'Second thread' };

const catalog = [
  ['upload', 'upload', ['phone', 'desktop'], 'The start screen.'],
  ['settings', 'settings', ['phone', 'desktop'], 'Settings, one capture per screenful.'],
  ['panel-low', 'panel-low', ['phone'], 'The low word sheet.'],
];

describe('the screenshot library', () => {
  it('groups the parts of one state into one entry per size and scheme', () => {
    const run = {
      theme: 'dark',
      results: [
        { size: 'phone', key: 'settings', part: 2, file: '02-settings-2.png' },
        { size: 'phone', key: 'settings', part: 1, file: '02-settings-1.png' },
        { size: 'desktop', key: 'upload', part: 0, file: '01-upload.png' },
      ],
    };
    const entries = entriesFromRun(run, stampA);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ key: 'settings', size: 'phone', theme: 'dark', files: ['02-settings-1.png', '02-settings-2.png'], commit: 'aaa1111' });
  });

  it('replaces only the screens taken again, and removes parts that are no longer taken', () => {
    const before = [
      { key: 'settings', size: 'phone', theme: 'light', files: ['02-settings-1.png', '02-settings-2.png', '02-settings-3.png'], ...stampA },
      { key: 'upload', size: 'phone', theme: 'light', files: ['01-upload.png'], ...stampA },
    ];
    const incoming = entriesFromRun({ theme: 'light', results: [
      { size: 'phone', key: 'settings', part: 1, file: '02-settings-1.png' },
      { size: 'phone', key: 'settings', part: 2, file: '02-settings-2.png' },
    ] }, stampB);
    const { entries, remove } = mergeEntries(before, incoming);
    expect(remove).toEqual(['light/phone/02-settings-3.png']);
    expect(entries.find((e: { key: string }) => e.key === 'settings')).toMatchObject({ commit: 'bbb2222', files: ['02-settings-1.png', '02-settings-2.png'] });
    expect(entries.find((e: { key: string }) => e.key === 'upload')).toMatchObject({ commit: 'aaa1111' });
  });

  it('keeps the old picture of a screen that could not be reached, marked as a failed try', () => {
    const before = [{ key: 'upload', size: 'desktop', theme: 'sepia', files: ['01-upload.png'], ...stampA }];
    const incoming = entriesFromRun({ theme: 'sepia', results: [{ size: 'desktop', key: 'upload', skipped: 'timed out' }] }, stampB);
    const { entries, remove } = mergeEntries(before, incoming);
    expect(remove).toEqual([]);
    expect(entries[0]).toMatchObject({ commit: 'aaa1111', files: ['01-upload.png'], failed: 'timed out (tried at bbb2222)' });
  });

  it('writes an index that names each picture, its commit and laptop for the desktop size', () => {
    const entries = [
      { key: 'upload', size: 'desktop', theme: 'light', files: ['01-upload.png'], ...stampA },
      { key: 'panel-low', size: 'phone', theme: 'light', files: ['03-panel-low.png'], ...stampB },
    ];
    const index = renderIndex(entries, catalog, '2026-12-08T13:00:00.000Z');
    expect(index).toContain('- laptop, light: 2026-12-08 10:00, aaa1111, by "First thread". `light/laptop/01-upload.png`');
    expect(index).toContain('bbb2222 (branch claude/x, not on main yet)');
    expect(index).toContain('- phone, light: not taken');
    expect(index).not.toContain('panel-low\n\nThe low word sheet.\n\n- laptop');
  });

  it('names the states a run neither took nor gave a reason for', () => {
    const results = [
      { key: 'practice-start', file: '54-practice-start.png' },
      { key: 'practice-revealed', skipped: 'timed out' },
    ];
    expect(statesUnaccountedFor(['practice-start', 'practice-front', 'practice-revealed'], 'desktop', results)).toEqual(['practice-front']);
  });

  it('does not miss a state that the catalog takes at the other size only', () => {
    expect(statesUnaccountedFor(['layers-menu'], 'phone', [])).toEqual([]);
    expect(statesUnaccountedFor(['layers-menu'], 'desktop', [])).toEqual(['layers-menu']);
  });
});
