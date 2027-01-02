// @vitest-environment node
/**
 * What a part of the screen has to wait for is asked for with useAnswer (src/app/use-answer.ts), not with an effect that
 * waits and then sets state. Of the 139 faults seen on 29 and 30 December 2026, 31 came from effects like that: each had
 * to remember by itself to leave out a late answer, to forget the word before, and to begin before the screen is drawn.
 *
 * The effects listed here do something else than ask one question and show its answer. Add one only with such a reason.
 */
import { parse } from '@babel/parser';
import { describe, expect, it } from 'vitest';

/** By file, how many there may be and what they do instead. */
const SOMETHING_ELSE: Readonly<Record<string, { effects: number; because: string }>> = {
  'src/app/chapter-end.tsx': { effects: 1, because: 'counts again only when the reader has stopped marking for a moment' },
  'src/app/components/PracticeView.tsx': { effects: 1, because: 'chooses for the reader what to practise once the chapters ahead are read' },
  'src/app/components/settings/StepSample.tsx': { effects: 1, because: 'shows each definition as it comes, one after the other' },
  'src/app/components/sort/SortView.tsx': { effects: 1, because: 'starts a round once its words are read' },
  'src/app/components/vocab/meaning.ts': { effects: 1, because: 'looks a row up only while it is on screen, a few at a time' },
  'src/app/components/vocab/use-book-scan.ts': { effects: 1, because: 'shows how far the reading of the book has come' },
  'src/app/components/vocab/use-closing.ts': { effects: 1, because: 'waits for a movement to end' },
  'src/app/components/vocab/use-lemmas.ts': { effects: 2, because: 'gathers the words of the rows that are on screen' },
  'src/app/components/vocab/use-list-waits.ts': { effects: 1, because: 'waits for a picture to be drawn' },
  'src/app/components/vocab/use-search-details.ts': { effects: 1, because: 'shows the results a step at a time' },
  'src/app/lazy.tsx': { effects: 1, because: 'fetches a part of the app, and tries again when it could not' },
  'src/app/use-press-drawn.ts': { effects: 1, because: 'waits for a picture to be drawn' },
};

interface Node {
  type: string;
  name?: string;
  [field: string]: unknown;
}

const SOURCES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['../../src/**/*.{ts,tsx}', '!../../src/**/*.d.ts'], { query: '?raw', import: 'default', eager: true })).map(
    ([path, text]) => [path.replace('../../', ''), text],
  ),
);

const isNode = (value: unknown): value is Node => typeof (value as Node | null)?.type === 'string';

/** The node and everything in it. */
function* nodesIn(node: Node): Generator<Node> {
  yield node;
  for (const value of Object.values(node)) for (const child of Array.isArray(value) ? value : [value]) if (isNode(child)) yield* nodesIn(child);
}

const calls = (node: Node, name: RegExp): boolean => node.type === 'CallExpression' && name.test((node.callee as Node).name ?? '');

/** The functions that useState gave: setFound of `const [found, setFound] = useState()`. */
function settersIn(nodes: readonly Node[]): Set<string | undefined> {
  const states = nodes.filter((node) => node.type === 'VariableDeclarator' && isNode(node.init) && calls(node.init, /^useState$/) && (node.id as Node).type === 'ArrayPattern');
  return new Set(states.map((state) => ((state.id as Node).elements as (Node | null)[])[1]?.name));
}

const waits = (node: Node): boolean =>
  node.type === 'AwaitExpression' || (node.type === 'MemberExpression' && /^(then|finally)$/.test((node.property as Node).name ?? ''));

/** How many effects in the text wait for something and set state. */
function effectsThatWait(text: string): number {
  if (!/\buse(Layout)?Effect\(/.test(text)) return 0;
  const nodes = [...nodesIn(parse(text, { sourceType: 'module', plugins: ['typescript', 'jsx'] }).program as unknown as Node)];
  const setters = settersIn(nodes);
  return nodes.filter((node) => {
    if (!calls(node, /^use(Layout)?Effect$/)) return false;
    const inside = [...nodesIn(node)];
    return inside.some(waits) && inside.some((part) => part.type === 'Identifier' && setters.has(part.name));
  }).length;
}

describe('what the screen waits for is asked for in one way', () => {
  it('sees an effect that waits and sets state', () => {
    const waiting = `const [found, setFound] = useState(null); useEffect(() => { void lookUp(word).then(setFound); }, [word]);`;
    const notWaiting = `const [found, setFound] = useState(null); useEffect(() => setFound(null), [word]);`;
    expect([effectsThatWait(waiting), effectsThatWait(notWaiting)]).toEqual([1, 0]);
  });

  it('is asked for with useAnswer (src/app/use-answer.ts)', () => {
    const found = Object.entries(SOURCES).map(([file, text]) => [file, effectsThatWait(text)] as const);
    const waiting = Object.fromEntries(found.filter(([, effects]) => effects > 0));
    expect(waiting).toEqual(Object.fromEntries(Object.entries(SOMETHING_ELSE).map(([file, { effects }]) => [file, effects])));
  });
});
