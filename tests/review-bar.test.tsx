import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineFocused, exitReview, gradeFocused, reader } from '../src/app/actions';
import { BottomBar } from '../src/app/components/BottomBar';
import { analyserStates, focusMode, language } from '../src/app/state';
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
      counts: signal({ unknown: 1, learning: 0, known: 0 }),
      review: { active: signal(false), focusMoved: signal<HTMLElement | null>(null) },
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

    fireEvent.click(bar.getByRole('button', { name: 'Prev' }));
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
    expect(bar.getByRole('button', { name: 'Unknown' }).title).toBe('Mark as unknown and go to the next word (1 marks without moving)');

    fireEvent.click(bar.getByRole('button', { name: 'Definition' }));
    expect(defineFocused).toHaveBeenCalledOnce();
    fireEvent.click(bar.getByRole('button', { name: 'Exit' }));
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

  it('colours the grades like the statuses', () => {
    (reader.review.active as { value: boolean }).value = true;
    render(<BottomBar />);
    expect(screen.getByRole('button', { name: 'Unknown' }).classList.contains('stat-unknown')).toBe(true);
    expect(screen.getByRole('button', { name: 'Learning' }).classList.contains('stat-learning')).toBe(true);
    expect(screen.getByRole('button', { name: 'Known' }).classList.contains('stat-known')).toBe(true);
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
    // A grade changes the status, then the focus moves on: only the next word is announced.
    casa!.dataset.level = '2';
    act(() => void ((reader.counts as { value: object }).value = { unknown: 1, learning: 0, known: 1 }));
    expect(region.textContent).toBe('casa, learning');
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
    expect(region.textContent).toBe('Downloading the Japanese word data');
    act(() => void (analyserStates.value = { ja: { kind: 'loading', progress: 0.5 } }));
    expect(container.textContent).toContain('Japanese word data 50%');
    expect(region.textContent).toBe('Downloading the Japanese word data');
    act(() => void (analyserStates.value = { ja: { kind: 'on' } }));
    expect(region.textContent).toBe('Japanese word data ready');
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
