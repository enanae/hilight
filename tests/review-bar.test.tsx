import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineFocused, exitReview, gradeFocused, reader } from '../src/app/actions';
import { BottomBar } from '../src/app/components/BottomBar';
import { analyserStates, focusMode, language, levels } from '../src/app/state';
import { DEFAULT_LEVELS, parseLevels } from '../src/levels/config';
import { createReviewSession } from '../src/reader/review';

vi.mock('../src/app/actions', async () => {
  const { signal } = await import('@preact/signals');
  return {
    reader: {
      book: signal(null),
      sectionIndex: signal(0),
      progress: signal(0),
      busy: signal(false),
      partLabel: signal(null),
      rtl: signal(false),
      counts: signal({ 0: 1, 1: 0, 2: 0 }),
      review: { active: signal(false), focusMoved: signal<HTMLElement | null>(null), includeKnown: signal(false), toggleFilter: vi.fn() },
      reviewMove: vi.fn(async () => {}),
    },
    wordPieces: (span: HTMLElement) => [span],
    gradeFocused: vi.fn(async () => {}),
    defineFocused: vi.fn(),
    exitReview: vi.fn(),
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  (reader.review.active as { value: boolean }).value = false;
});

describe('the review bar', () => {
  it('is absent outside review mode', () => {
    const { container } = render(<BottomBar />);
    expect(container.querySelector('.bottom-bar-review')).toBeNull();
  });

  it('has touch controls that call the review actions', async () => {
    (reader.review.active as { value: boolean }).value = true;
    const { container } = render(<BottomBar />);
    const bar = within(container.querySelector<HTMLElement>('.bottom-bar-review')!);

    fireEvent.click(bar.getByRole('button', { name: 'Previous' }));
    fireEvent.click(bar.getByRole('button', { name: 'Next' }));
    expect(reader.reviewMove).toHaveBeenNthCalledWith(1, 'prev');
    expect(reader.reviewMove).toHaveBeenNthCalledWith(2, 'next');

    for (const name of ['Unknown', 'Learning', 'Known']) {
      fireEvent.click(bar.getByRole('button', { name }));
      await act(async () => {});
    }
    expect(vi.mocked(gradeFocused).mock.calls).toEqual([[0], [1], [2]]);
    // A grade button also moves on to the next word.
    await vi.waitFor(() => expect(vi.mocked(reader.reviewMove).mock.calls).toEqual([['prev'], ['next'], ['next'], ['next'], ['next']]));
    expect(bar.getByRole('button', { name: 'Unknown' }).title).toBe('Mark as unknown and move to the next word (press 1 to mark without moving)');

    fireEvent.click(bar.getByRole('button', { name: 'Definition' }));
    expect(defineFocused).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Exit review' }));
    expect(exitReview).toHaveBeenCalledOnce();
  });

  it('ignores a second quick grade tap, and grade taps while the next section loads', async () => {
    (reader.review.active as { value: boolean }).value = true;
    render(<BottomBar />);
    let save!: () => void;
    vi.mocked(gradeFocused).mockImplementationOnce(() => new Promise<void>((resolve) => (save = resolve)));
    fireEvent.click(screen.getByRole('button', { name: 'Known' }));
    fireEvent.click(screen.getByRole('button', { name: 'Unknown' }));
    await act(async () => save());
    expect(vi.mocked(gradeFocused).mock.calls).toEqual([[2]]);
    expect(vi.mocked(reader.reviewMove).mock.calls).toEqual([['next']]);
    (reader.busy as { value: boolean }).value = true;
    fireEvent.click(screen.getByRole('button', { name: 'Known' }));
    await act(async () => {});
    expect(gradeFocused).toHaveBeenCalledOnce();
    (reader.busy as { value: boolean }).value = false;
  });

  it('tells a screen reader the word in focus and its status, once per move', async () => {
    (reader.review.active as { value: boolean }).value = true;
    const focusMoved = reader.review.focusMoved as { value: HTMLElement | null };
    const { container } = render(<BottomBar />);
    const region = container.querySelector<HTMLElement>('.bottom-bar-review [aria-live="polite"]')!;
    expect(region.classList.contains('visually-hidden')).toBe(true);
    document.body.innerHTML += '<p><span class="hl-word" data-level="1">casa</span> <span class="hl-word" data-level="0">perro</span></p>';
    const [casa, perro] = document.querySelectorAll<HTMLElement>('.hl-word');
    act(() => void (focusMoved.value = casa!));
    expect(region.textContent).toBe('casa, learning');
    // The focused word's grade is boxed on its button.
    expect(container.querySelector('.review-grade.current')?.textContent).toBe('Learning');
    // A grade changes the status, then the focus moves on: only the next word is announced.
    casa!.dataset.level = '2';
    act(() => void ((reader.counts as { value: object }).value = { 0: 1, 1: 0, 2: 1 }));
    expect(region.textContent).toBe('casa, learning');
    expect(container.querySelector('.review-grade.current')?.textContent).toBe('Known');
    act(() => void (focusMoved.value = perro!));
    expect(region.textContent).toBe('perro, unknown');
    act(() => void (focusMoved.value = null));
    expect(region.textContent).toBe('');
  });

  it('the review session’s focusMoved follows moves, not grades', () => {
    document.body.innerHTML = '<p><span class="hl-word" data-word="a" data-level="0">a</span> <span class="hl-word" data-word="b" data-level="0">b</span></p>';
    const session = createReviewSession();
    const seen: Array<string | null> = [];
    const stop = session.focusMoved.subscribe((span) => seen.push(span?.textContent ?? null));
    session.enter(document.body);
    document.querySelector<HTMLElement>('.hl-word')!.dataset.level = '1';
    session.move('next');
    session.exit();
    stop();
    expect(seen).toEqual([null, 'a', 'b', null]);
  });

  it('announces a word data download when it starts and when it is done, not every percent', () => {
    language.value = 'ja';
    const { container } = render(<BottomBar />);
    const region = container.querySelector<HTMLElement>('.bottom-bar-stats [aria-live="polite"]')!;
    expect(region.textContent).toBe('');
    act(() => void (analyserStates.value = { ja: { kind: 'loading', progress: 0 } }));
    expect(region.textContent).toBe('Downloading Japanese word data');
    act(() => void (analyserStates.value = { ja: { kind: 'loading', progress: 0.5 } }));
    expect(container.textContent).toContain('Japanese word data 50%');
    expect(region.textContent).toBe('Downloading Japanese word data');
    act(() => void (analyserStates.value = { ja: { kind: 'on' } }));
    expect(region.textContent).toBe('Japanese word data is ready');
    // In focus mode the focus bar says it instead; the bottom bar is hidden.
    act(() => void (focusMode.value = true));
    expect(container.querySelector('.bottom-bar-stats [aria-live]')).toBeNull();
    focusMode.value = false;
    analyserStates.value = {};
  });

  it('appears when review starts', () => {
    const { container } = render(<BottomBar />);
    act(() => void ((reader.review.active as { value: boolean }).value = true));
    expect(container.querySelector('#bottom-bar')?.classList.contains('review-active')).toBe(true);
  });
});

describe('the bottom bar', () => {
  it('shows each count in its words’ mark, formatted, followed by its name', () => {
    (reader.counts as { value: object }).value = { 0: 3215, 1: 33, 2: 1501 };
    const { container } = render(<BottomBar />);
    const stat = (level: number) => container.querySelector(`.stat-level[data-level="${level}"]`);
    expect(stat(0)?.querySelector('.level-mark[data-level="0"]')?.textContent).toBe('3,215');
    expect(stat(1)?.querySelector('.level-mark[data-level="1"]')?.textContent).toBe('33');
    expect(stat(0)?.textContent).toBe('3,215 unknown');
    expect(stat(2)?.textContent).toBe('1,501 known');
  });

  it('is mirrored for a right-to-left book, the percentage isolated from the chapter label', () => {
    (reader.rtl as { value: boolean }).value = true;
    (reader.book as { value: object | null }).value = { sectionCount: 3, toc: [] };
    (reader.partLabel as { value: string | null }).value = '١ الطفل الذي نجا';
    const { container } = render(<BottomBar />);
    expect(container.querySelector('#bottom-bar')?.getAttribute('dir')).toBe('rtl');
    expect(container.querySelector('.position-percent')?.tagName).toBe('BDI');
    // The keyboard hints are the interface's English, left to right.
    expect(container.querySelector('.bottom-bar-hints')?.getAttribute('dir')).toBe('ltr');
    (reader.rtl as { value: boolean }).value = false;
    (reader.book as { value: object | null }).value = null;
    (reader.partLabel as { value: string | null }).value = null;
  });

  it('isolates the chapter label, so a right-to-left title keeps its order before the percentage', () => {
    (reader.book as { value: object | null }).value = { sectionCount: 3, toc: [] };
    (reader.partLabel as { value: string | null }).value = '١ الطفل الذي نجا';
    const { container } = render(<BottomBar />);
    const label = container.querySelector('.bottom-bar-position .position-label');
    expect(label?.tagName).toBe('BDI');
    expect(label?.textContent).toBe('١ الطفل الذي نجا');
    expect(container.querySelector('.bottom-bar-position')?.textContent).toBe('١ الطفل الذي نجا · 0%');
    (reader.book as { value: object | null }).value = null;
    (reader.partLabel as { value: string | null }).value = null;
  });

  it('puts the exit button in the counts row during review', () => {
    (reader.review.active as { value: boolean }).value = true;
    const { container } = render(<BottomBar />);
    const exit = screen.getByRole('button', { name: 'Exit review' });
    expect(exit.parentElement).toBe(container.querySelector('#bottom-bar'));
    expect(container.querySelector('.review-controls')?.contains(exit)).toBe(false);
  });
});

describe('the bottom bar with the reader\'s levels', () => {
  afterEach(() => void (levels.value = DEFAULT_LEVELS));

  it('shows one count per level, in order, named for screen readers and in tooltips', () => {
    levels.value = parseLevels([
      { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
      { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
      { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
      { id: 2, name: 'Known', color: 'green', style: 'none' },
    ]);
    (reader.counts as { value: object }).value = { 0: 5, 1: 2, 3: 1, 2: 9 };
    const { container } = render(<BottomBar />);
    const stats = [...container.querySelectorAll('.stat-level')];
    expect(stats.map((s) => s.textContent)).toEqual(['5 unknown', '2 learning', '1 Useful nouns', '9 known']);
    expect(stats.map((s) => s.classList.contains('stat-middle'))).toEqual([false, true, true, false]);
    expect(stats[2]!.getAttribute('title')).toBe('Words marked “Useful nouns” in this chapter (counting every time a word appears)');
    expect(stats[1]!.getAttribute('title')).toBe('Learning words in this chapter (counting every time a word appears)');
  });
});
