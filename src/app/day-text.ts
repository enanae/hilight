/** Days and times as Backups and Recent changes write them. */
import { daysBefore } from '../days';

/** "Thu 27 Nov, 21:40"; with the year when it is not this year's. */
export function dayAndTime(at: number, now = Date.now()): string {
  const date = new Date(at);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  const day = date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(!sameYear && { year: 'numeric' }),
  });
  const time = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${day}, ${time}`;
}

/** "13 Oct". */
export function shortDay(at: number): string {
  return new Date(at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

/** "Today, 11:02", "Yesterday", "5 Dec". */
export function whenText(at: number, now = Date.now()): string {
  const days = daysBefore(at, now);
  if (days === 0) return `Today, ${new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  if (days === 1) return 'Yesterday';
  return shortDay(at);
}
