import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { INNER_PAGES } from '../src/app/settings-book';

it('the walk through the app in the iPhone simulator opens every page of Settings: a new one gets a line in safari-walk.js', () => {
  const walk = readFileSync('tools/ios-probe/safari-walk.js', 'utf8');
  const missing = Object.keys(INNER_PAGES).filter((page) => !walk.includes(`page: '${page}'`));
  expect(missing).toEqual([]);
});
