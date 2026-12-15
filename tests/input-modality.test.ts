import { beforeEach, describe, expect, it } from 'vitest';
import { focusedByKeyboard } from '../src/app/input-modality';

const key = (name: string, target: EventTarget = window) => void target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
const pointer = () => window.dispatchEvent(new Event('pointerdown'));

function button(): HTMLButtonElement {
  const b = document.createElement('button');
  document.body.append(b);
  return b;
}

beforeEach(() => {
  document.body.replaceChildren();
  pointer();
});

describe('which control counts as reached from the keyboard', () => {
  it('counts a control the reader tabbed to', () => {
    const b = button();
    key('Tab');
    b.focus();
    expect(focusedByKeyboard(b)).toBe(true);
  });

  it('does not count a control that got focus back after Escape closed what it opened', () => {
    const vocab = button();
    pointer();
    vocab.focus();
    // In the dialog the reader used Space and Escape; closing hands focus back to the button.
    vocab.blur();
    key(' ');
    key('Escape');
    vocab.focus();
    expect(focusedByKeyboard(vocab)).toBe(false);
  });

  it('does not count it either after tabbing inside the dialog', () => {
    const vocab = button();
    const inside = button();
    pointer();
    vocab.focus();
    key('Tab');
    inside.focus();
    key('Escape');
    vocab.focus();
    expect(focusedByKeyboard(vocab)).toBe(false);
  });

  it('does not count the control again after the reader tabbed to it and pressed it', () => {
    const vocab = button();
    const inside = button();
    key('Tab');
    vocab.focus();
    key('Enter', vocab);
    inside.focus();
    expect(focusedByKeyboard(inside)).toBe(false);
    key('Escape');
    vocab.focus();
    expect(focusedByKeyboard(vocab)).toBe(false);
  });

  it('does not count it after Space either', () => {
    const vocab = button();
    key('Tab');
    vocab.focus();
    key(' ', vocab);
    vocab.blur();
    key('Escape');
    vocab.focus();
    expect(focusedByKeyboard(vocab)).toBe(false);
  });

  it('counts the control the reader tabbed to and did not press, also after focus left and came back', () => {
    const vocab = button();
    const other = button();
    key('Tab');
    vocab.focus();
    // Enter on another control does not undo it.
    key('Enter', other);
    other.focus();
    vocab.focus();
    expect(focusedByKeyboard(vocab)).toBe(true);
  });

  it('forgets the tabbed control once a pointer is used', () => {
    const b = button();
    key('Tab');
    b.focus();
    pointer();
    b.blur();
    key('Escape');
    b.focus();
    expect(focusedByKeyboard(b)).toBe(false);
  });
});

describe('which focused element wears no ring', () => {
  const quiet = (el: Element) => el.hasAttribute('data-focus-quiet');

  it('marks focus the app moves after a tap, and only that element', () => {
    const close = button();
    pointer();
    close.focus();
    expect(quiet(close)).toBe(true);
    expect(document.documentElement.hasAttribute('data-focus-quiet')).toBe(false);
  });

  it('unmarks it when the reader presses a key, and marks it again after a tap', () => {
    const close = button();
    pointer();
    close.focus();
    key('Tab');
    expect(quiet(close)).toBe(false);
    pointer();
    expect(quiet(close)).toBe(true);
  });

  it('leaves the element focused before unmarked', () => {
    const first = button();
    const second = button();
    pointer();
    first.focus();
    second.focus();
    expect(quiet(first)).toBe(false);
    expect(quiet(second)).toBe(true);
  });

  it('never marks a field the reader types into', () => {
    const field = document.createElement('input');
    document.body.append(field);
    pointer();
    field.focus();
    expect(quiet(field)).toBe(false);
  });

  it('marks a control inside a shadow root', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const inner = document.createElement('button');
    host.attachShadow({ mode: 'open' }).append(inner);
    pointer();
    inner.focus();
    expect(quiet(inner)).toBe(true);
  });
});
