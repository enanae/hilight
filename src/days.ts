/**
 * What counts as the same day, as today and as yesterday: days of the calendar where the reader is, never 24 hours. A
 * day is 23 or 25 hours long when the clocks change, so 24 hours before Monday 00:30 can be Saturday.
 */

/** The local day of a time, as "2026-12-04". */
export function dayOf(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** When the local day of a time began, in milliseconds since 1970. */
export function startOfDay(at: number): number {
  return new Date(at).setHours(0, 0, 0, 0);
}

export function isSameDay(a: number, b: number): boolean {
  return dayOf(a) === dayOf(b);
}

/** How many days of the calendar `at` is before `now`: 0 is today, 1 is yesterday, and less than 0 is still to come. */
export function daysBefore(at: number, now: number): number {
  return calendarDay(now) - calendarDay(at);
}

/** Days are counted in UTC, where every day has 24 hours. */
function calendarDay(at: number): number {
  const d = new Date(at);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / (24 * 60 * 60 * 1000);
}

/** "Thursday 3 December"; with the year when it is not this year's. */
export function dayName(at: number, now = Date.now()): string {
  const date = new Date(at);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  // Some browsers put a comma after the weekday.
  return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(!sameYear && { year: 'numeric' }) }).replace(',', '');
}

/** When the local day after a time's own begins. */
export function startOfNextDay(at: number): number {
  return new Date(at).setHours(24, 0, 0, 0);
}
