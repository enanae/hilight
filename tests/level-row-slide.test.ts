import { describe, expect, it } from 'vitest';
import { cellAt, followFinger } from '../src/app/level-row-slide';

const row = [0, 1, 2, 3, 4].map((i) => ({ left: i * 60, right: (i + 1) * 60, top: 100, bottom: 144 }));

describe('cellAt: which level cell a sliding finger is over', () => {
  it('finds the cell under the finger', () => {
    expect(cellAt(row, 10, 120)).toBe(0);
    expect(cellAt(row, 130, 120)).toBe(2);
    expect(cellAt(row, 299, 120)).toBe(4);
  });
  it('keeps the cell when the finger drifts a row height above or below', () => {
    expect(cellAt(row, 130, 60)).toBe(2);
    expect(cellAt(row, 130, 185)).toBe(2);
  });
  it('holds nothing once the finger is well off the row', () => {
    expect(cellAt(row, 130, 40)).toBe(-1);
    expect(cellAt(row, 130, 200)).toBe(-1);
    expect(cellAt(row, 320, 120)).toBe(-1);
    expect(cellAt([], 10, 10)).toBe(-1);
  });
});

/** A row of three level cells and Ignore, laid out 60 px apart (jsdom has no layout). */
function makeRow() {
  const el = document.createElement('div');
  const picked: string[] = [];
  const names = ['Unknown', 'Learning', 'Known'];
  names.forEach((name, i) => {
    const button = document.createElement('button');
    button.dataset.name = name;
    button.getBoundingClientRect = () => ({ left: i * 60, right: (i + 1) * 60, top: 0, bottom: 44 }) as DOMRect;
    button.addEventListener('click', () => picked.push(name));
    el.append(button);
  });
  const ignore = document.createElement('button');
  ignore.textContent = 'Ignore';
  ignore.getBoundingClientRect = () => ({ left: 180, right: 240, top: 0, bottom: 44 }) as DOMRect;
  ignore.addEventListener('click', () => picked.push('Ignore'));
  el.append(ignore);
  document.body.append(el);
  return { el, cells: [...el.querySelectorAll('button')], picked };
}

const finger = (type: string, x: number, y = 20) => new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y });

describe('followFinger: the held name follows a finger along the level row', () => {
  it('moves the held cell with the finger and picks the cell it lets go on', () => {
    const { el, cells, picked } = makeRow();
    const stop = followFinger(el);
    cells[0]!.dispatchEvent(finger('pointerdown', 20));
    expect(cells[0]!.classList.contains('held')).toBe(true);
    cells[0]!.dispatchEvent(finger('pointermove', 80));
    expect(el.classList.contains('sliding')).toBe(true);
    expect(cells[1]!.classList.contains('held')).toBe(true);
    expect(cells[0]!.classList.contains('held')).toBe(false);
    cells[0]!.dispatchEvent(finger('pointermove', 150));
    expect(cells[2]!.classList.contains('held')).toBe(true);
    cells[0]!.dispatchEvent(finger('pointerup', 150));
    expect(picked).toEqual(['Known']);
    expect(el.querySelector('.held')).toBeNull();
    expect(el.classList.contains('sliding')).toBe(false);
    stop();
    el.remove();
  });
  it('picks nothing when let go off the row or on Ignore', () => {
    const { el, cells, picked } = makeRow();
    const stop = followFinger(el);
    cells[0]!.dispatchEvent(finger('pointerdown', 20));
    cells[0]!.dispatchEvent(finger('pointermove', 80, 200));
    expect(el.querySelector('.held')).toBeNull();
    cells[0]!.dispatchEvent(finger('pointerup', 80, 200));
    cells[0]!.dispatchEvent(finger('pointerdown', 20));
    cells[0]!.dispatchEvent(finger('pointermove', 200));
    expect(el.querySelector('.held')).toBeNull();
    cells[0]!.dispatchEvent(finger('pointerup', 200));
    expect(picked).toEqual([]);
    stop();
    el.remove();
  });
  it('leaves a finger that goes up or down to the page, and a mouse to its hover', () => {
    const { el, cells } = makeRow();
    const stop = followFinger(el);
    cells[0]!.dispatchEvent(finger('pointerdown', 20));
    cells[0]!.dispatchEvent(finger('pointermove', 22, 60));
    expect(el.classList.contains('sliding')).toBe(false);
    expect(el.querySelector('.held')).toBeNull();
    cells[0]!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', isPrimary: true, clientX: 20, clientY: 20 }));
    expect(el.querySelector('.held')).toBeNull();
    stop();
    el.remove();
  });
});
