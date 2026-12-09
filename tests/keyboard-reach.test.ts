/** R23 daniel: the arrow keys in a pick-one row, Z on the Undo on screen, and finding a control again after a step. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pickOneKey, pickOneStep } from '../src/app/pick-one-keys';
import { isUndoKey, undoByKey } from '../src/app/undo-key';
import { findControl, markControl } from '../src/app/focus';

function keydown(target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(event);
  return event;
}

/** jsdom lays nothing out: every element counts as drawn. */
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('the arrow keys in a pick-one row', () => {
  it('step to the next or previous cell, wrapping round, and the other way in right-to-left text', () => {
    expect(pickOneStep('ArrowRight', 0, 3, false)).toBe(1);
    expect(pickOneStep('ArrowLeft', 0, 3, false)).toBe(2);
    // ↑ ↓ move along a column only; in a row they stay the place's own.
    expect(pickOneStep('ArrowDown', 2, 3, false)).toBeNull();
    expect(pickOneStep('ArrowDown', 2, 3, false, true)).toBe(0);
    expect(pickOneStep('ArrowUp', 1, 3, false, true)).toBe(0);
    expect(pickOneStep('ArrowRight', 1, 3, false, true)).toBeNull();
    expect(pickOneStep('ArrowLeft', 0, 3, true)).toBe(1);
    expect(pickOneStep('Home', 2, 3, false)).toBe(0);
    expect(pickOneStep('End', 0, 3, false)).toBe(2);
    expect(pickOneStep('Enter', 0, 3, false)).toBeNull();
  });

  it('move the focus to the next cell and pick it, skipping a greyed-out cell and leaving a chosen one alone', () => {
    const row = document.createElement('div');
    row.className = 'joined-row';
    const picked: string[] = [];
    const cells = ['New', 'Some', 'Off', 'Lots'].map((name) => {
      const cell = document.createElement('button');
      cell.textContent = name;
      cell.disabled = name === 'Off';
      cell.setAttribute('aria-pressed', String(name === 'Lots'));
      cell.addEventListener('click', () => picked.push(name));
      row.append(cell);
      return cell;
    });
    document.body.append(row);
    window.addEventListener('keydown', pickOneKey, true);
    cells[0]!.focus();
    const event = keydown(cells[0]!, 'ArrowRight');
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(cells[1]);
    expect(picked).toEqual(['Some']);
    keydown(cells[1]!, 'ArrowRight');
    expect(document.activeElement).toBe(cells[3]);
    // Already chosen: not pressed again (Vocabulary's level filter lets a chosen cell go).
    expect(picked).toEqual(['Some']);
    // Shift+arrow and a button outside a row are left alone.
    expect(keydown(cells[3]!, 'ArrowLeft', { shiftKey: true }).defaultPrevented).toBe(false);
    const lone = document.createElement('button');
    document.body.append(lone);
    expect(keydown(lone, 'ArrowRight').defaultPrevented).toBe(false);
    window.removeEventListener('keydown', pickOneKey, true);
  });
});

describe('Z on the Undo on screen', () => {
  it('is Z or Ctrl+Z, not Shift (redo) or Alt', () => {
    expect(isUndoKey({ key: 'z', shiftKey: false, altKey: false, repeat: false })).toBe(true);
    expect(isUndoKey({ key: 'Z', shiftKey: true, altKey: false, repeat: false })).toBe(false);
    expect(isUndoKey({ key: 'z', shiftKey: false, altKey: true, repeat: false })).toBe(false);
    expect(isUndoKey({ key: 'x', shiftKey: false, altKey: false, repeat: false })).toBe(false);
  });

  it('presses the Undo shown, but not from a text field, and not where a place has its own Z', () => {
    const undo = document.createElement('button');
    undo.className = 'undo-button';
    const pressed = vi.fn();
    undo.addEventListener('click', pressed);
    const field = document.createElement('input');
    document.body.append(undo, field);

    const fromField = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true });
    field.dispatchEvent(fromField);
    expect(undoByKey(Object.defineProperty(fromField, 'composedPath', { value: () => [field] }))).toBe(false);

    const event = new KeyboardEvent('keydown', { key: 'z', cancelable: true });
    Object.defineProperty(event, 'composedPath', { value: () => [document.body] });
    expect(undoByKey(event)).toBe(true);
    expect(pressed).toHaveBeenCalledTimes(1);

    const sortUndo = document.createElement('button');
    sortUndo.dataset.key = 'z';
    document.body.append(sortUndo);
    const again = new KeyboardEvent('keydown', { key: 'z', cancelable: true });
    Object.defineProperty(again, 'composedPath', { value: () => [document.body] });
    expect(undoByKey(again)).toBe(false);
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('does nothing when no Undo is offered', () => {
    const event = new KeyboardEvent('keydown', { key: 'z', cancelable: true });
    Object.defineProperty(event, 'composedPath', { value: () => [document.body] });
    expect(undoByKey(event)).toBe(false);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('a control found again after its page was drawn anew', () => {
  const page = (labels: string[]) => {
    const root = document.createElement('div');
    for (const label of labels) {
      const button = document.createElement('button');
      button.textContent = label;
      root.append(button);
    }
    return root;
  };

  it('is the control with the same words, else the one in its old place', () => {
    const before = page(['Reading', 'Text', 'Levels']);
    const mark = markControl(before, before.children[1]!)!;
    expect(mark).toEqual({ tag: 'BUTTON', text: 'Text', index: 1 });
    const after = page(['Back up', 'Reading', 'Text', 'Levels']);
    expect(findControl(after, mark)?.textContent).toBe('Text');
    const renamed = page(['Reading', 'Text size', 'Levels']);
    expect(findControl(renamed, mark)?.textContent).toBe('Text size');
  });
});
