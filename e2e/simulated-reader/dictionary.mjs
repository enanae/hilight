/**
 * The dictionary a simulated reader's device reaches: Wiktionary's own answers, from a file of recorded ones, each held
 * back as on a mobile network. One that is not in the file yet is read from Wiktionary's page and added.
 */
import { copyFileSync, existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { RecordedDictionary } from '../lib/recorded-dictionary.mjs';

const RECORDED = fileURLToPath(new URL('../../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url));

export class ReaderDictionary {
  constructor(file, { answerMs }) {
    if (!existsSync(file)) copyFileSync(RECORDED, file);
    this.recorded = new RecordedDictionary(file, { fromRenderedPages: true });
    this.answerMs = answerMs;
    this.fetchedSinceAsked = 0;
  }

  /** { status, body } for a request to Wiktionary. */
  async answer(url) {
    const isRecorded = Object.hasOwn(this.recorded.answers, url);
    if (!isRecorded) this.fetchedSinceAsked++;
    const [[status, body]] = await Promise.all([this.recorded.answer(url), sleep(this.answerMs)]);
    return { status, body };
  }

  /**
   * How many answers had to be fetched since this was last asked. They take seconds that a reader's own device would not
   * have waited, so a press with any of them says nothing about HiLight's speed.
   */
  takeFetched() {
    const fetched = this.fetchedSinceAsked;
    this.fetchedSinceAsked = 0;
    return fetched;
  }

  save() {
    this.recorded.save();
  }
}
