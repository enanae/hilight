/**
 * Vibration where a web page can have it. Android browsers have the
 * Vibration API, with patterns. iPhone Safari has none; since iOS 18 a
 * switch (`<input type="checkbox" switch>`) gives the system's own tick when
 * it is toggled, so one tick is made by toggling a hidden one. That gives no
 * pattern, and it ticks only while a tap of the reader's is being handled:
 * one called from a timer is silent. Computers have none.
 */

/** Milliseconds on, off, on… as the Vibration API takes them. */
export type Pattern = readonly number[];

export function canVibrate(): boolean {
  // Desktop Chrome has navigator.vibrate but nothing to shake: only a device with a touch screen can (design check B5).
  return (typeof navigator.vibrate === 'function' && navigator.maxTouchPoints > 0) || isApplePhoneOrTablet();
}

export function vibrate(pattern: Pattern): void {
  if (typeof navigator.vibrate === 'function') {
    navigator.vibrate([...pattern]);
  } else if (isApplePhoneOrTablet()) {
    tickWithSwitch();
  }
}

/** An iPhone or iPad (an iPad says it is a Mac, but a Mac has no touch screen). */
function isApplePhoneOrTablet(): boolean {
  return /iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
}

function tickWithSwitch(): void {
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  label.setAttribute('aria-hidden', 'true');
  label.style.display = 'none';
  label.append(input);
  document.body.append(label);
  label.click();
  label.remove();
}
