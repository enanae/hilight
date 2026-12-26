/**
 * The dictionary forms of the chapter shown are kept for the next time a book is opened (forms/kept-answers.ts), once
 * its words are marked and the language's table of forms is in use.
 */
import { effect, signal } from '@preact/signals';
import { onFormTable } from '../forms/registry';
import { reader } from './book-reader';
import { keepTableAnswers } from './form-tables';
import { prepareAhead } from './prepare-ahead';
import { language } from './state';

export function watchChapterForms(): void {
  /** Counts up as a table comes into use, or answers otherwise: a book found to be in an older spelling. */
  const answers = signal(0);
  onFormTable(() => void answers.value++);
  effect(() => {
    void answers.value;
    void reader.sectionIndex.value;
    const lang = language.value;
    if (reader.book.value === null || reader.marking.value) return;
    return prepareAhead('dictionary forms for next time', () => keepTableAnswers(lang, reader.sectionWords()));
  });
}
