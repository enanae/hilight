import { describe, expect, it } from 'vitest';
import { smallerPage } from '../small-page-plugin';

describe('the built page made smaller', () => {
  it('leaves out the comments and nothing else', () => {
    expect(smallerPage('<head>\n  <!-- one\n  two -->\n  <title>HiLight</title>\n</head>')).toBe('<head>\n  <title>HiLight</title>\n</head>');
  });

  it('keeps every file of the import map, in the order of their names', () => {
    const page = smallerPage('<script type="importmap">{"imports":{"/b.js":"/b-1.js","/a.js":"/a-2.js"}}</script>');
    expect(page).toBe('<script type="importmap">{"imports":{"/a.js":"/a-2.js","/b.js":"/b-1.js"}}</script>');
  });

  it('leaves a page with no import map as it is', () => {
    expect(smallerPage('<p>HiLight</p>')).toBe('<p>HiLight</p>');
  });
});
