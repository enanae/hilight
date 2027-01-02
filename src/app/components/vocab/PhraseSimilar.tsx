/**
 * A saved phrase's Similar tab (Ane, 10 Dec: "let's not put the user decision of is this a similar phrase to seas
 * tonto [on the reading screen]. can instead maybe put it on something like a family tab for the phrase vocab
 * screen?"): the near-matches of the phrase in the open book (also-seen.ts shapesInBook: its words in other forms, in
 * its order, with only small words between, "era tan tonto" for "seas tonto"), each in its sentence, with a question
 * the reader answers once. Counted, a shape is kept with the phrase (variants.ts): it is marked as the phrase in the
 * book, and the phrase's count and Context take it in. Not the same, it is not suggested again. Each answer can be
 * taken back on the spot.
 */
import type { JSX } from 'preact';
import { whileWorking } from '../../while-working';
import { useEffect, useState } from 'preact/hooks';
import { isKept, shapesInBook, type SeenShape } from '../../../phrases/also-seen';
import { forms } from '../../../phrases/forms';
import { phraseStore, type PhraseVariant, type SavedPhrase } from '../../../phrases/store';
import { withDeclined, withVariant, withoutVariant } from '../../../phrases/variants';
import type { Book } from '../../../types';
import { bookSplitting } from '../../state';
import { LevelMark } from '../LevelMark';
import { WaitWords } from '../WaitWords';

/** The variant a shape found in the book stands for. */
function variantOfShape(shape: SeenShape): PhraseVariant {
  return { text: shape.text, words: shape.words, forms: shape.key.split(' '), sentence: shape.sentence, added: new Date().toISOString() };
}

export function PhraseSimilar({ row, form, book }: { row: SavedPhrase; form: string; book: Book | null }): JSX.Element {
  // Looked for once per phrase and book: an answer changes the row, and the list stays as it was found, so that the
  // row answered stays under the finger with its Undo.
  const [found, setFound] = useState<{ id: string; shapes: SeenShape[] } | null>(null);
  // The row before each answer given here, for its Undo; the answer, by the shape's key.
  const [answered, setAnswered] = useState<ReadonlyMap<string, { before: SavedPhrase; counted: boolean }>>(new Map());
  useEffect(() => {
    setAnswered(new Map());
    if (!book) return setFound(null);
    const controller = new AbortController();
    const lang = row.language;
    void forms
      .load(lang)
      .then(() => shapesInBook({ book, language: lang, splitting: bookSplitting.peek() }, row, (word) => forms.formOf(lang, word), controller.signal))
      .then((shapes) => !controller.signal.aborted && setFound({ id: row.id, shapes }))
      .catch(() => !controller.signal.aborted && setFound({ id: row.id, shapes: [] }));
    return () => controller.abort();
  }, [book, row.id]);

  if (!book) return <p class="vt-word-empty">Open a book to see other forms of this phrase in it.</p>;
  if (found?.id !== row.id) return <p class="vt-word-empty"><WaitWords>Looking through the book…</WaitWords></p>;
  if (found.shapes.length === 0) return <p class="vt-word-empty">No other forms of this phrase in this book.</p>;

  const now = () => phraseStore.get(row.language, row.id) ?? row;
  // A phrase not saved yet (opened from the phrase panel) is saved only when a level is picked: no answers until then.
  const saved = phraseStore.get(row.language, row.id) !== undefined;
  const answer = async (shape: SeenShape, counted: boolean) => {
    const before = now();
    setAnswered(new Map([...answered, [shape.key, { before, counted }]]));
    await phraseStore.put(counted ? withVariant(before, variantOfShape(shape)) : withDeclined(before, shape.key));
  };
  const undo = async (shape: SeenShape) => {
    const given = answered.get(shape.key);
    if (!given) return;
    const next = new Map(answered);
    next.delete(shape.key);
    setAnswered(next);
    const current = now();
    if (given.counted) {
      const kept = current.variants?.find((v) => v.forms.join(' ') === shape.key);
      await phraseStore.put(kept ? withoutVariant(current, kept) : current);
    } else await phraseStore.put({ ...current, notSame: (current.notSame ?? []).filter((key) => key !== shape.key) });
  };
  const stopCounting = async (shape: SeenShape) => {
    const current = now();
    const kept = current.variants?.find((v) => v.forms.join(' ') === shape.key);
    if (kept) await phraseStore.put(withoutVariant(current, kept));
  };

  return (
    <div class="vt-similar">
      <p class="vt-similar-head">
        Other forms of <span class="book-lang" lang={row.language}>{form}</span> in this book
      </p>
      {!saved && <p class="vt-info vt-similar-unsaved">Pick a level to save this phrase. Then you can count these as the same phrase.</p>}
      <ul class="vt-sentence-list">
        {found.shapes.map((shape) => {
          const given = answered.get(shape.key);
          const counted = given ? given.counted : isKept(row, shape);
          return (
            <li key={shape.key} class="vt-sentence-row vt-similar-row" data-key={shape.key}>
              <p class="vt-sentence book-lang" lang={row.language} dir="auto">
                <Sentence shape={shape} level={counted ? row.level : null} />
              </p>
              {saved && (
              <div class="vt-similar-actions">
                {given ? (
                  <>
                    <span class="vt-similar-said">{given.counted ? 'Counted as this phrase' : 'Won’t be suggested again'}</span>
                    <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(() => undo(shape))}>
                      Undo
                    </button>
                  </>
                ) : counted ? (
                  <>
                    <span class="vt-similar-said">Counted as this phrase</span>
                    <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(() => stopCounting(shape))}>
                      Stop counting it
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(() => answer(shape, true))}>
                      Count it as this phrase
                    </button>
                    <button type="button" class="btn btn-secondary btn-small" onClick={whileWorking(() => answer(shape, false))}>
                      Not the same
                    </button>
                  </>
                )}
              </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The shape's sentence, the shape marked: in the phrase's mark once counted, else underlined, as a question. */
function Sentence({ shape, level }: { shape: SeenShape; level: SavedPhrase['level'] | null }): JSX.Element {
  const at = shape.sentence.indexOf(shape.text);
  if (at < 0) return <>{shape.text}</>;
  const marked = level === null ? <span class="vt-similar-shape">{shape.text}</span> : <LevelMark level={level} class="vt-sentence-word">{shape.text}</LevelMark>;
  return (
    <>
      {shape.sentence.slice(0, at)}
      {marked}
      {shape.sentence.slice(at + shape.text.length)}
    </>
  );
}
