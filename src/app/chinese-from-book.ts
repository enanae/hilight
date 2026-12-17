/**
 * Until the reader chooses which characters Chinese words are written in (Settings, Language), the first Chinese book
 * they open chooses (promise F-042): a book printed in Simplified characters no longer has its words saved and listed
 * in Traditional ones. Nothing changes once the reader has saved Chinese words, or once a choice is stored.
 */
import { writtenScript } from '../text/chinese-script';
import type { Book } from '../types';
import { vocabulary } from '../vocab/vocabulary';
import { CHINESE_VARIANT_KEY, chineseVariant } from './state';
import { readStored, writeStored } from '../storage';

/** The first sections looked at: the script shows within a page or two, after a title page or contents. */
const SECTIONS_LOOKED_AT = 4;

export async function followFirstChineseBook(book: Book): Promise<void> {
  if (readStored(CHINESE_VARIANT_KEY) !== null || vocabulary.saved('zh').length > 0) return;
  let text = '';
  for (let index = 0; index < Math.min(book.sectionCount, SECTIONS_LOOKED_AT); index++) {
    text += (await book.textBlocks(index).catch(() => [])).join('');
  }
  const script = writtenScript(text);
  if (script === null) return;
  const variant = script === 'traditional' ? 'tw' : 'cn';
  chineseVariant.value = variant;
  writeStored(CHINESE_VARIANT_KEY, variant);
}
