/**
 * "today", "yesterday", "9 days ago", counted in calendar days on this device. One copy: the start page and the backup
 * reminder each had their own, word for word.
 */
import { formatCount } from './format';

export function daysAgoText(at: number, now: number = Date.now()): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const days = Math.max(0, Math.round(day(now) - day(at)));
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${formatCount(days)} days ago`;
}
