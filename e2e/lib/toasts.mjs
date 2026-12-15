/**
 * A toast on demand, for tests about where toasts are drawn: two files dropped on the page at once, which the
 * app answers with the notice that one book opens at a time (actions.ts, ONE_BOOK_AT_A_TIME). The first file is
 * not a book, so nothing opens and the dialog or panel open now stays. A file that is not a book no longer gives
 * an error toast: it gets its own screen (story O4).
 */
export async function raiseNotice(page) {
  await page.evaluate(() => {
    const files = new DataTransfer();
    files.items.add(new File(['Not a book.'], 'notes.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    files.items.add(new File(['Not a book either.'], 'more-notes.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: files, bubbles: true, cancelable: true }));
  });
}
