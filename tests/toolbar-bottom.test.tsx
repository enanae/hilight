import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { modal, toolbarBottom } from '../src/app/state';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      busy: signal(false),
      counts: signal({ unknown: 0, learning: 0, known: 0 }),
      partLabel: signal(null),
      rtl: signal(false),
      review: { active: signal(false), includeKnown: signal(false), focused: () => null },
      mount: vi.fn(() => () => {}),
      startReview: vi.fn(),
    },
    changeLanguage: vi.fn(async () => {}),
    openBookFile: vi.fn(async () => {}),
    closeBook: vi.fn(),
    markChapterKnown: vi.fn(async () => {}),
    toggleFocusMode: vi.fn(),
    retryDefinition: vi.fn(),
    pressedWordRect: () => null,
    pressedWordSpan: () => null,
    pressedWordScroller: () => null,
  };
});

beforeAll(() => import('../src/app/components/SettingsModal'), 30_000);

afterEach(() => {
  cleanup();
  toolbarBottom.value = false;
  modal.value = null;
});

describe('the toolbar at the bottom', () => {
  it('puts a class on the app container while the setting is on', async () => {
    const { container } = render(<App />);
    const app = container.querySelector('.app')!;
    expect(app.classList.contains('toolbar-bottom')).toBe(false);
    await act(() => void (toolbarBottom.value = true));
    expect(app.classList.contains('toolbar-bottom')).toBe(true);
  });

  it('is a switch under Appearance in Settings, off by default, stored when turned on', async () => {
    render(<App />);
    await act(() => void (modal.value = 'settings'));
    const toggle = await screen.findByRole('switch', { name: /Toolbar at the bottom/ });
    expect((toggle as HTMLInputElement).checked).toBe(false);
    await act(() => void fireEvent.click(toggle));
    expect(toolbarBottom.value).toBe(true);
    expect(localStorage.getItem('hilight-toolbar-bottom')).toBe('on');
  });
});
