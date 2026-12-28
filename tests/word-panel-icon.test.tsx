import { render } from '@testing-library/preact';
import { expect, it } from 'vitest';
import { Icon } from '../src/app/components/Icon';
import { WordPanelIcon } from '../src/app/components/word-panel/WordPanelIcon';

it("draws the word panel's own icons with the same lines as the app's", () => {
  const own = render(<WordPanelIcon name="basic-form" />).container.querySelector('svg')!;
  const app = render(<Icon name="listen" />).container.querySelector('svg')!;
  const look = (svg: Element) => svg.getAttributeNames().map((name) => `${name}=${svg.getAttribute(name)}`);
  expect(own.querySelectorAll('circle, path')).toHaveLength(2);
  expect(look(own)).toEqual(look(app));
});

it("draws the app's icons too", () => {
  const drawn = (html: Element) => html.innerHTML;
  expect(drawn(render(<WordPanelIcon name="listen" />).container)).toBe(drawn(render(<Icon name="listen" />).container));
});
