// @vitest-environment node
// A spelling the table of forms lacks follows its usual word (src/forms/usual.ts): Dutch "nederlandse", from Nederlands.
import { expect, it } from 'vitest';
import { parseFormTable } from '../src/forms/table';
import { withUsualFirst } from '../src/forms/usual';

const TABLE = parseFormTable(['#hilight-forms 1 lemma-edits', 'groot 5e'].join('\n') + '\n');

it('follows its usual word, and the table answers for the rest', () => {
  const table = withUsualFirst(TABLE, new Map([['nederlandse', 'nederlands']]));
  expect(table.candidates('nederlandse')).toEqual(['nederlands']);
  expect(table.candidates('grote')).toEqual(TABLE.candidates('grote'));
  expect(table.candidates('engelse')).toBeNull();
});
