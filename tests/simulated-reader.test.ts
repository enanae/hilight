import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { pageAskedFor } from '../e2e/simulated-reader/dictionary.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { openExperimenterDoor, openReaderDoor, readerGuide } from '../e2e/simulated-reader/doors.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { asRealWords } from '../e2e/simulated-reader/invented-words.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { largerChanges, noticedPictures, ScreenWatch } from '../e2e/simulated-reader/screen-watch.mjs';
// @ts-expect-error: a plain JavaScript tool, without types
import { toldToReader } from '../e2e/simulated-reader/session.mjs';

const frame = (at: number, png = `picture at ${at}`) => ({ at, png });
const times = (pictures: { ms: number }[]) => pictures.map(({ ms }) => ms);

describe('the pictures a reader gets after a press', () => {
  it('are the ones that stayed long enough to notice, and the last', () => {
    // A quick movement (0 to 100 ms), a picture that stays for a second, and what comes after it.
    const frames = [1000, 1050, 1100, 2100, 2150].map((at) => frame(at));
    expect(times(noticedPictures(frames, 1000))).toEqual([100, 1150]);
  });

  it('are few, with the last always among them', () => {
    const frames = Array.from({ length: 20 }, (_, i) => frame(1000 + i * 500));
    const shown = noticedPictures(frames, 1000);
    expect(shown.length).toBeLessThanOrEqual(5);
    expect(times(shown).at(-1)).toBe(19 * 500);
  });

  it('leave out a small sign that keeps moving, but show it as it is now', () => {
    const little = (one: string, other: string) => one[0] === other[0];
    const kept = largerChanges([frame(1, 'panel, dot left'), frame(2, 'panel, dot right'), frame(3, 'panel, dot left again')], little);
    expect(kept).toEqual([frame(1, 'panel, dot left again')]);
  });
});

describe('waiting for the screen after a press', () => {
  it('goes on while a still screen says that something is on its way', async () => {
    const watch = new ScreenWatch();
    const pressed = Date.now();
    const saysWait = async () => Date.now() - pressed < 2600;
    watch.see('Looking up…', pressed);
    const seen = await watch.settled({ began: pressed, pressed, saysWait });
    expect(Date.now() - pressed).toBeGreaterThanOrEqual(2600);
    expect(seen.still).toBe(true);
  }, 10_000);
});

describe('what a reader is told after a press', () => {
  const seen = { changedAfterMs: 2400, stillAfterMs: 2410, still: true, pictures: [{ ms: 2410 }] };

  it('is how long the screen took', () => {
    expect(toldToReader(seen, ['/a.png'])).toBe('The screen changed after 2.4 seconds.\n/a.png  (now)');
  });

  it('names the wait to the first change and to rest apart', () => {
    const told = toldToReader({ ...seen, changedAfterMs: 20, pictures: [{ ms: 350 }, { ms: 2410 }] }, ['/a.png', '/b.png']);
    expect(told).toContain('began to change at once, and stood still after 2.4 seconds');
    expect(told).toContain('/a.png  (seen after 0.3 seconds)');
  });

  it('says so when nothing changed', () => {
    expect(toldToReader({ changedAfterMs: null, stillAfterMs: null, still: true, pictures: [] }, ['/a.png'])).toContain('Nothing on the screen changed');
  });
});

describe('the two addresses', () => {
  const doors: { close: () => void }[] = [];
  afterEach(() => doors.splice(0).forEach((door) => door.close()));

  const fakeSession = (isRunning: boolean) => ({
    isRunning,
    options: { setup: 'android', language: 'es', record: '/the/record' },
    hands: { tap: () => {}, type: () => {} },
    press: vi.fn(async () => 'The screen changed at once.'),
    device: { page: { evaluate: async () => 42 } },
  });

  async function open(openDoor: (session: unknown, port: number) => Promise<{ address: () => { port: number }; close: () => void }>, session: unknown) {
    const door = await openDoor(session, 0);
    doors.push(door);
    return async (path: string) => {
      const response = await fetch(`http://127.0.0.1:${door.address().port}/${path}`);
      return { status: response.status, text: await response.text() };
    };
  }

  it("give the reader nothing that a reader couldn't see", async () => {
    const ask = await open(openReaderDoor, fakeSession(false));
    for (const name of ['state', 'eval?js=1', 'info', 'clock', 'later', 'constructor']) expect((await ask(name)).status).toBe(404);
    expect((await ask('')).text.trim()).toBe(readerGuide().trim());
  });

  it('let the experimenter look inside only while the reader is not at work', async () => {
    const during = await open(openExperimenterDoor, fakeSession(true));
    expect(await during('eval?js=1')).toMatchObject({ status: 500, text: expect.stringContaining('the reader is at work') });
    const after = await open(openExperimenterDoor, fakeSession(false));
    expect((await after('eval?js=1')).text.trim()).toBe('42');
  });

  it('keep typed text as it was typed, and take places as numbers', async () => {
    const session = fakeSession(true);
    const ask = await open(openReaderDoor, session);
    await ask('type?text=007');
    await ask('tap?x=12&y=30.5');
    expect(session.press.mock.calls).toEqual([
      ['type', { text: '007' }],
      ['tap', { x: 12, y: 30.5 }],
    ]);
  });
});

describe('a reader who comes back', () => {
  it('is told how long ago it was, and their own note', () => {
    expect(readerGuide({ days: 4, note: 'Tapping a word shows what it means.' })).toContain('You last used HiLight 4 days ago. This is what you still know from then: "Tapping a word shows what it means."');
    expect(readerGuide({ days: 1 })).toContain('yesterday. You do not remember anything in particular.');
  });

  it('is not spoken of to someone new', () => {
    expect(readerGuide()).not.toContain('last used');
  });
});

describe('an invented word that the reader types', () => {
  const invented = { ventana: 'lorpana', ventanas: 'lorpanas' };

  it('is the real word for HiLight', () => {
    expect(asRealWords('La Lorpana, LORPANAS', invented)).toBe('La Ventana, VENTANAS');
  });

  it('leaves other words alone', () => {
    expect(asRealWords('the window: 12', invented)).toBe('the window: 12');
  });
});

describe('a definition that had to be fetched', () => {
  it('is known in the record by its word, whichever way the app asked for it', () => {
    const wiktionary = 'https://en.wiktionary.org';
    expect(pageAskedFor(`${wiktionary}/api/rest_v1/page/definition/Schl%C3%BCssel`)).toBe('Schlüssel');
    expect(pageAskedFor(`${wiktionary}/w/api.php?action=parse&page=%E6%B2%B3&prop=sections`)).toBe('河');
    expect(pageAskedFor(`${wiktionary}/w/api.php?action=query&titles=casa`)).toBe('casa');
  });
});
