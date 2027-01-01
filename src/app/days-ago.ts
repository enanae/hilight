/**
 * "today", "yesterday", "9 days ago", counted in calendar days on this device. One copy: the start page and the backup
 * reminder each had their own, word for word.
 */
import { daysBefore } from '../days';
import { formatCount } from './format';

export function daysAgoText(at: number, now: number = Date.now()): string {
  const days = Math.max(0, daysBefore(at, now));
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${formatCount(days)} days ago`;
}
