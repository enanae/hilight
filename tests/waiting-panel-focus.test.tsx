/** @vitest-environment jsdom */
import { cleanup, render } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { ContentsWaiting, VocabularyWaiting } from '../src/app/components/frame/PanelWaiting';

afterEach(cleanup);

describe('a panel closed while its code is fetched', () => {
  it.each([
    ['Contents', ContentsWaiting],
    ['Vocabulary', VocabularyWaiting],
  ])('%s opened from the menu gives focus back to the text, so that Space turns the page', (_, Waiting) => {
    document.body.innerHTML = '<div class="reader-area open"><div class="epub-scroller" tabindex="-1"></div></div><button id="btn-desk"></button>';
    document.getElementById('btn-desk')!.focus();
    const { unmount, container } = render(<Waiting />);
    expect(container.contains(document.activeElement)).toBe(true);
    unmount();
    expect(document.activeElement?.className).toBe('epub-scroller');
  });
});
