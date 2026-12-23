import { describe, expect, it } from 'vitest';
import { freshBlock, highlightWords, markedRuns, markRun, wordSpans } from '../src/reader/highlighter';

const levelOf = () => 0 as const;

describe('freshBlock: a section split again a block at a time', () => {
  it('marks one block anew off the page and puts it back in one change, leaving the others', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>The <b>c</b>at sat.</p><p>A dog <span class="hl-chunk">ran far</span>.</p>';
    highlightWords(root, 'en', levelOf);
    const [first, second] = root.querySelectorAll('p');
    const firstBefore = first!.innerHTML;
    const runs = markedRuns(root);
    expect(runs.map((r) => r.text)).toEqual(['The cat sat.', 'A dog ran far.']);

    const fresh = freshBlock(runs[1]!, root, '.hl-word, .hl-chunk');
    expect(fresh?.run.text).toBe('A dog ran far.');
    markRun(fresh!.run, 'en', levelOf);
    fresh!.commit();
    expect(root.querySelectorAll('p')[1]).toBe(second);
    expect(second!.querySelector('.hl-chunk')).toBeNull();
    expect(wordSpans(second!).map((s) => s.textContent)).toEqual(['A', 'dog', 'ran', 'far']);
    expect(first!.innerHTML).toBe(firstBefore);
    expect(root.textContent).toBe('The cat sat.A dog ran far.');
  });

  it('leaves out the white space between paragraphs, whose element is the whole chapter (23 Dec 2026)', () => {
    const root = document.createElement('div');
    root.innerHTML = '<section>\n<p>The cat.</p>\n<p>* * *</p>\n<p>A dog.</p>\n</section>';
    highlightWords(root, 'en', levelOf);
    expect(markedRuns(root).map((run) => run.text)).toEqual(['The cat.', 'A dog.']);
  });

  it('keeps a word cut by markup in its pieces', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>The <b>c</b>at sat.</p>';
    highlightWords(root, 'en', levelOf);
    const fresh = freshBlock(markedRuns(root)[0]!, root, '.hl-word');
    markRun(fresh!.run, 'en', levelOf);
    fresh!.commit();
    expect(wordSpans(root).map((s) => s.dataset.word)).toEqual(['the', 'cat', 'sat']);
    expect(root.querySelector('p')!.textContent).toBe('The cat sat.');
  });

  it('unwraps in place a block that holds other blocks, leaving theirs', () => {
    const root = document.createElement('div');
    root.innerHTML = '<div>Big cat<p>Small dog</p></div>';
    highlightWords(root, 'en', levelOf);
    const runs = markedRuns(root);
    const fresh = freshBlock(runs[0]!, root, '.hl-word');
    expect(fresh?.run.text).toBe('Big cat');
    expect(wordSpans(root.querySelector('p')!).length).toBe(2);
    markRun(fresh!.run, 'en', levelOf);
    fresh!.commit();
    expect(wordSpans(root).map((s) => s.textContent)).toEqual(['Big', 'cat', 'Small', 'dog']);
  });

  it('keeps a block split the same way on the page, its word spans and their state with it', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>A dog ran far.</p>';
    highlightWords(root, 'en', levelOf);
    const before = wordSpans(root);
    before[1]!.classList.add('hl-pressed');
    const fresh = freshBlock(markedRuns(root)[0]!, root, '.hl-word');
    const made: HTMLElement[] = [];
    markRun(fresh!.run, 'en', levelOf, (span) => made.push(span));
    const kept = fresh!.commit();
    expect(wordSpans(root)).toEqual(before);
    expect(made.map((span) => kept?.get(span))).toEqual(before);
    expect(before[1]!.classList.contains('hl-pressed')).toBe(true);
  });

  it('puts a block split otherwise on the page', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>A dog ran far.</p>';
    highlightWords(root, 'en', levelOf);
    const before = wordSpans(root);
    const fresh = freshBlock(markedRuns(root)[0]!, root, '.hl-word');
    markRun(fresh!.run, 'en', (word) => (word === 'dog' ? 2 : 0));
    expect(fresh!.commit()).toBeNull();
    expect(wordSpans(root)[0]).not.toBe(before[0]);
    expect(wordSpans(root)[1]!.dataset.level).toBe('2');
  });
});
