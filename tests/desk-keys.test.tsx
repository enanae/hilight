/** @vitest-environment jsdom */
// RT7: the desk, the note box and Settings' switches with the keyboard.
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deskKeyTarget } from '../src/app/components/Footline';
import { BookSwitch } from '../src/app/components/settings/parts';

const key = (k: string, shiftKey = false) => ({ key: k, shiftKey, ctrlKey: false, metaKey: false, altKey: false });

afterEach(cleanup);

describe('keys on the open desk (RT7)', () => {
  it('the arrows move along the list that grows up from ⋯ (SP4): up to the next place, down back, going round', () => {
    expect(deskKeyTarget(key('ArrowUp'), 0, 7, false)).toBe(1);
    expect(deskKeyTarget(key('ArrowDown'), 0, 7, false)).toBe(6);
    expect(deskKeyTarget(key('ArrowUp'), 6, 7, false)).toBe(0);
    expect(deskKeyTarget(key('ArrowRight'), 1, 7, false)).toBeNull();
    expect(deskKeyTarget(key('Home'), 4, 7, false)).toBe(0);
    expect(deskKeyTarget(key('End'), 1, 7, false)).toBe(6);
  });

  it('Tab goes round the places and the footline button', () => {
    expect(deskKeyTarget(key('Tab'), 2, 6, false)).toBe(3);
    expect(deskKeyTarget(key('Tab'), 5, 6, false)).toBe('button');
    expect(deskKeyTarget(key('Tab'), -1, 6, true)).toBe(0);
    expect(deskKeyTarget(key('Tab', true), 0, 6, false)).toBe('button');
    expect(deskKeyTarget(key('Tab', true), -1, 6, true)).toBe(5);
  });

  it('from elsewhere (the desk opened with the mouse) Tab or an arrow takes the first place', () => {
    expect(deskKeyTarget(key('Tab'), -1, 6, false)).toBe(0);
    expect(deskKeyTarget(key('ArrowUp'), -1, 6, false)).toBe(0);
  });

  it('leaves other keys alone', () => {
    expect(deskKeyTarget(key('Enter'), 0, 6, false)).toBeNull();
    expect(deskKeyTarget(key('a'), 0, 6, false)).toBeNull();
    expect(deskKeyTarget({ ...key('ArrowUp'), ctrlKey: true }, 0, 6, false)).toBeNull();
  });
});

describe('a switch in Settings (RT7)', () => {
  it('flips with Enter, as with Space', () => {
    const onChange = vi.fn();
    render(<BookSwitch label="Cover the definition" checked={false} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('switch'), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
