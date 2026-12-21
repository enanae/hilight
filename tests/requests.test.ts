/** Requests wait for the chapter end (round A, story MA6). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addReadingTime, answer, ask, chapterEndReached, overdueRequest, putAway, READING_CAP_MS, requestForChapterEnd, waitingRequests, type Request } from '../src/app/requests';

const request = (id: Request['id'], atRisk: boolean): Request => ({ id, message: id, label: 'Do it', run: vi.fn(), dismissed: vi.fn(), atRisk });

beforeEach(() => {
  waitingRequests.value = [];
  chapterEndReached();
});

describe('requests', () => {
  it('waits for the chapter end, most urgent first: storage note, backup, Home Screen', () => {
    ask(request('home-screen', false));
    ask(request('backup', true));
    ask(request('storage', true));
    expect(waitingRequests.value.map((r) => r.id)).toEqual(['storage', 'backup', 'home-screen']);
    expect(requestForChapterEnd.value?.id).toBe('storage');
  });

  it('runs the button or hears of Not now, and is then gone', () => {
    const backup = request('backup', true);
    const invite = request('home-screen', false);
    ask(backup);
    ask(invite);
    answer(backup);
    expect(backup.run).toHaveBeenCalledOnce();
    putAway(invite);
    expect(invite.dismissed).toHaveBeenCalledOnce();
    expect(waitingRequests.value).toEqual([]);
  });

  it('shows a request about words at risk above the bottom bar after 30 minutes of reading with no chapter end', () => {
    ask(request('home-screen', false));
    addReadingTime(READING_CAP_MS);
    // Not about words at risk: it keeps waiting for the chapter end.
    expect(overdueRequest.value).toBeNull();
    const backup = request('backup', true);
    ask(backup);
    addReadingTime(READING_CAP_MS - 1);
    expect(overdueRequest.value).toBeNull();
    addReadingTime(1);
    expect(overdueRequest.value).toBe(backup);
    // A chapter end reached: it waits there instead.
    chapterEndReached();
    expect(overdueRequest.value).toBeNull();
  });
});

describe('the wait for a chapter end, across visits (B3)', () => {
  it('keeps the reading time counted in an earlier visit', async () => {
    localStorage.setItem('hilight-read-since-end', String(READING_CAP_MS - 1000));
    vi.resetModules();
    const fresh = await import('../src/app/requests');
    fresh.ask({ id: 'storage', message: 'Back up now and then', label: 'Back up now', run: () => {}, atRisk: true });
    expect(fresh.overdueRequest.value).toBeNull();
    fresh.addReadingTime(1000);
    // Waited long enough across visits, but the reader has only just come back: it waits for some reading first.
    expect(fresh.overdueRequest.value).toBeNull();
    fresh.addReadingTime(fresh.SETTLE_IN_MS - 1000);
    expect(fresh.overdueRequest.value?.id).toBe('storage');
    fresh.chapterEndReached();
    expect(localStorage.getItem('hilight-read-since-end')).toBe('0');
  });
});
