// @vitest-environment node
/** Today and yesterday are days of the calendar, also in the nights when the clocks change (src/days.ts). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { daysAgoText } from '../src/app/days-ago';
import { whenText } from '../src/app/day-text';
import { dayName, dayOf, daysBefore, isSameDay } from '../src/days';
import { whenSaid } from '../src/diary/sittings';

const zone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'Europe/Oslo';
});
afterAll(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

const at = (text: string) => new Date(text).getTime();

describe('the days of the calendar', () => {
  it('starts a new day at midnight, not after 24 hours', () => {
    expect(isSameDay(at('2026-12-26T00:00'), at('2026-12-26T23:59'))).toBe(true);
    expect(isSameDay(at('2026-12-26T23:59'), at('2026-12-27T00:00'))).toBe(false);
    expect(daysBefore(at('2026-12-26T23:59'), at('2026-12-27T00:01'))).toBe(1);
    expect(daysBefore(at('2026-12-28T09:00'), at('2026-12-27T09:00'))).toBe(-1);
    expect(dayOf(at('2026-12-04T10:00'))).toBe('2026-12-04');
  });

  it('counts across a new year', () => {
    expect(daysBefore(at('2026-12-31T12:00'), at('2027-01-01T01:00'))).toBe(1);
  });

  it('writes the year only when it is another one', () => {
    expect(dayName(at('2026-12-03T10:00'), at('2026-12-27T10:00'))).toBe('Thursday 3 December');
    expect(dayName(at('2026-12-03T10:00'), at('2027-01-02T10:00'))).toBe('Thursday 3 December 2026');
  });
});

/** The day the clocks go forward has 23 hours, and the day they go back has 25. */
describe.each([
  { night: 'just after the day of 23 hours', now: '2027-03-29T00:30', yesterday: '2027-03-28T10:00', before: '2027-03-27T23:45' },
  { night: 'late on the day of 25 hours', now: '2027-10-31T23:30', yesterday: '2027-10-30T10:00', before: '2027-10-29T10:00' },
])('yesterday, $night', ({ now, yesterday, before }) => {
  it('is the day before in the calendar, wherever it is written', () => {
    expect(daysBefore(at(yesterday), at(now))).toBe(1);
    expect(daysBefore(at(before), at(now))).toBe(2);
    expect(whenSaid(at(yesterday), at(now))).toBe('yesterday morning');
    expect(whenSaid(at(before), at(now))).toMatch(/^on /);
    expect(whenText(at(yesterday), at(now))).toBe('Yesterday');
    expect(daysAgoText(at(yesterday), at(now))).toBe('yesterday');
    expect(daysAgoText(at(before), at(now))).toBe('2 days ago');
  });
});
