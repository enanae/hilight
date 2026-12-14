import { describe, expect, it } from 'vitest';
import { focusReturn } from '../src/app/focus';

describe('focus when a place closes with nowhere to go back to', () => {
  it('leaves the closing place: Help opened by ? on the start page, closed with Escape (Safari check, 14 Dec 2026)', () => {
    document.body.innerHTML = '<button id="start">Start with this book</button><dialog open><h2 tabindex="-1" class="frame-title">Help</h2></dialog>';
    const dialog = document.querySelector('dialog')!;
    const giveBack = focusReturn(dialog);
    dialog.querySelector<HTMLElement>('h2')!.focus();
    expect(dialog.contains(document.activeElement)).toBe(true);
    giveBack();
    expect(dialog.contains(document.activeElement)).toBe(false);
  });

  it('goes back to the control that opened the place', () => {
    document.body.innerHTML = '<button id="help">Help</button><dialog open><button id="close">Close</button></dialog>';
    const opener = document.querySelector<HTMLElement>('#help')!;
    opener.focus();
    const dialog = document.querySelector('dialog')!;
    const giveBack = focusReturn(dialog);
    dialog.querySelector<HTMLElement>('#close')!.focus();
    giveBack();
    expect(document.activeElement).toBe(opener);
  });
});
