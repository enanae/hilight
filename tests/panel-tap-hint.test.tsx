import { fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { gestureScheme, TAP_MARKS } from '../src/app/gesture-scheme';
import { PanelTapHint, PANEL_TAP_HINT_KEY } from '../src/app/components/vocab/PanelTapHint';

describe('the tap line beside words outside the book (R19 Q5)', () => {
  afterEach(() => {
    gestureScheme.value = 'hold-menu';
  });

  it('says nothing where a tap opens the word', () => {
    gestureScheme.value = 'hold-menu';
    const { container } = render(<PanelTapHint />);
    expect(container.textContent).toBe('');
  });

  it('says a tap marks a word where it does, and stays closed once closed', () => {
    gestureScheme.value = TAP_MARKS;
    const { container, unmount } = render(<PanelTapHint />);
    expect(container.textContent).toBe('Tap a word to mark it, as in your book.');
    fireEvent.click(screen.getByRole('button', { name: 'Close tip' }));
    expect(container.textContent).toBe('');
    expect(localStorage.getItem(PANEL_TAP_HINT_KEY)).toBe('closed');
    unmount();
    expect(render(<PanelTapHint />).container.textContent).toBe('');
  });
});
