/**
 * Line breaks inside Chinese and Japanese text. Some books (Project
 * Gutenberg's Japanese texts among them) keep the printed edition's line
 * breaks inside a paragraph. A browser shows such a break as a space, and
 * the word splitter then cuts a word in two: "きりぎ\nりす" became きり / ぎ /
 * りす (fix story S8). Written without spaces between words, these
 * languages lose nothing when a line break between two of their characters
 * goes.
 */

/** Characters of text set without spaces: kanji, kana, the prolonged sound mark, and the full-width punctuation between them. */
const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー々〆〇、。，．・「」『』（）！？';
/** A line break, with any spaces or tabs around it, between two such characters. */
const BREAK_BETWEEN = new RegExp(`(?<=[${CJK}])[ \\t]*[\\r\\n]+[ \\t]*(?=[${CJK}])`, 'gu');

/** The text without its line breaks between two Chinese or Japanese characters (also for the measuring tools). */
export function withoutCjkLineBreaks(text: string): string {
  return text.replace(BREAK_BETWEEN, '');
}

/** Drop every line break between two Chinese or Japanese characters in the text nodes under root. Returns how many text nodes changed. */
export function joinCjkLineBreaks(root: Document | Element): number {
  const doc = root instanceof Document ? root : root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let changed = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (!text.data.includes('\n') && !text.data.includes('\r')) continue;
    // Preformatted text keeps its lines.
    if (text.parentElement?.closest('pre')) continue;
    const joined = withoutCjkLineBreaks(text.data);
    if (joined !== text.data) {
      text.data = joined;
      changed++;
    }
  }
  return changed;
}
