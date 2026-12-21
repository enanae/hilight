// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addToGroup } from '../src/groups';

describe('addToGroup', () => {
  it('adds each value to its key’s group in place, in order', () => {
    const groups = new Map<string, number[]>();
    addToGroup(groups, 'es', 1);
    const es = groups.get('es');
    addToGroup(groups, 'de', 2);
    addToGroup(groups, 'es', 3);
    expect(groups.get('es')).toBe(es);
    expect([...groups]).toEqual([['es', [1, 3]], ['de', [2]]]);
  });

  it('groups 200,000 values in well under a second (a copy at each value took 74 s in a backup)', () => {
    const groups = new Map<string, number[]>();
    const started = performance.now();
    for (let i = 0; i < 200_000; i++) addToGroup(groups, 'es', i);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(groups.get('es')).toHaveLength(200_000);
  });
});
