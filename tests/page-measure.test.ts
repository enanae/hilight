/** @vitest-environment jsdom */
// A page's length is stored once settled; one stored before paragraphs off the page were left out is measured again.
import { beforeEach, describe, expect, it } from 'vitest';
import { createPageMeasure } from '../src/reader/page-measure';
import type { Book } from '../src/types';

const KEY = 'hilight-page-measure';
const book = { title: 'El ratón Pérez', author: 'Luis Coloma', sectionCount: 3 } as Book;
const measureOf = () => createPageMeasure(() => book, () => 'a layout');

beforeEach(() => localStorage.clear());

describe('the stored length of a page', () => {
  it('is used when the app is opened again', () => {
    measureOf().keep(900, 40);
    expect(measureOf().kept()).toMatchObject({ perScreen: 900, screens: 40 });
    expect(measureOf().settled()).toBe(true);
  });

  it('is measured again when it was stored before paragraphs off the page were left out', () => {
    measureOf().keep(900, 40);
    const { as: _, ...before } = JSON.parse(localStorage.getItem(KEY)!) as Record<string, unknown>;
    localStorage.setItem(KEY, JSON.stringify({ ...before, perScreen: 109.65, screens: 211.49 }));
    const opened = measureOf();
    expect(opened.kept()).toBeNull();
    expect(opened.keep(900, 40)).toBe(true);
  });
});
