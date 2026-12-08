import { describe, expect, it, vi } from 'vitest';
import { firstSentence, historiesFromSectionHtml, historyFor } from '../src/dictionary/wiktionary-history';

/** A language section of a Wiktionary page as the MediaWiki API answers it (saved 8 Dec 2026, style tags taken out). */
async function saved(name: string): Promise<unknown> {
  const { readFileSync } = await vi.importActual<{ readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
  return JSON.parse(readFileSync(`tests/fixtures/word-history/${name}.json`, 'utf8'));
}
/** A section answer made from a few lines of HTML. */
const section = (html: string) => ({ parse: { text: { '*': `<div class="mw-parser-output">${html}</div>` } } });

describe('word history from a Wiktionary page (WH2)', () => {
  it('reads the steps back in time, oldest first, with the first sentence in plain words', async () => {
    const [group, ...others] = historiesFromSectionHtml(await saved('es-hacer'), 'es');
    expect(others).toEqual([]);
    expect(group?.history.first).toBe('From Old Spanish fazer, from Latin facere.');
    expect(group?.history.steps).toEqual([
      { language: 'Latin', word: 'facere' },
      { language: 'Old Spanish', word: 'fazer' },
    ]);
    expect(group?.history.parts).toEqual([]);
    expect(group?.history.more).toBe(true);
    expect(group?.partsOfSpeech).toContain('Verb');
  });

  it('reads a Korean native word told as dates of first record: each record a step, oldest first', async () => {
    const [group] = historiesFromSectionHtml(await saved('ko-구름'), 'ko');
    expect(group?.history.steps).toEqual([
      { language: 'Late Old Korean', word: '屈林' },
      { language: 'Middle Korean', word: '구룸' }, // without the pitch dot (U+302E), which phone fonts draw as a box
    ]);
    expect(group?.history.first).toMatch(/^First attested in the Jīlín lèishì .*1103, as Late Old Korean 屈林\.$/);
    expect(group?.partsOfSpeech).toEqual(['Noun']);
  });

  it('reads the parts a word is built from', async () => {
    const [group] = historiesFromSectionHtml(await saved('de-unglaublich'), 'de');
    expect(group?.history.parts.map((p) => p.word)).toEqual(['un-', 'glauben', '-lich']);
    expect(group?.history.steps).toEqual([]);
    expect(group?.history.more).toBe(false);
  });

  it('leaves out a history that Wiktionary drew with an error, and keeps the page’s other history', async () => {
    const groups = historiesFromSectionHtml(await saved('ja-強'), 'ja');
    expect(groups).toHaveLength(1);
    expect(groups[0]?.history.first).toBe('From 強し (tsuyoshi), the Classical Japanese form of the adjective 強い (tsuyoi, “strong, durable, powerful”).');
    expect(groups[0]?.history.first).not.toMatch(/Lua|error|\(つよ\)/);
  });

  it('picks the history above the definition being shown, and none when it cannot tell', () => {
    const data = section(`
      <div class="mw-heading mw-heading3"><h3>Etymology 1</h3></div><p>From <span class="etyl">Old High German</span> <i class="Latn mention" lang="goh">banc</i>.</p>
      <div class="mw-heading mw-heading4"><h4>Noun</h4></div><ol><li>bench</li></ol>
      <div class="mw-heading mw-heading3"><h3>Etymology 2</h3></div><p>Borrowed from <span class="etyl">Italian</span> <i class="Latn mention" lang="it">banca</i>.</p>
      <div class="mw-heading mw-heading4"><h4>Verb</h4></div><ol><li>to bank</li></ol>`);
    const groups = historiesFromSectionHtml(data, 'de');
    expect(historyFor(groups, 'Verb')?.steps).toEqual([{ language: 'Italian', word: 'banca' }]);
    expect(historyFor(groups, 'Noun')?.first).toBe('From Old High German banc.');
    expect(historyFor(groups, 'Adjective')).toBeNull();
    expect(historyFor(groups.slice(0, 1), null)?.first).toBe('From Old High German banc.');
    // The page's only history, but above another part of speech (強: the kanji's definition, a name's history).
    expect(historyFor(groups.slice(0, 1), 'Verb')).toBeNull();
  });

  it('gives nothing for a section without a history', () => {
    const data = section('<div class="mw-heading mw-heading3"><h3>Noun</h3></div><ol><li>strength</li></ol>');
    expect(historiesFromSectionHtml(data, 'ja')).toEqual([]);
    expect(historyFor([], 'Noun')).toBeNull();
    expect(historiesFromSectionHtml({ error: { code: 'missingtitle' } }, 'ja')).toEqual([]);
  });

  it('keeps a short gloss the page gives for a step, and says Wiktionary’s own terms plainly', () => {
    const data = section(`<div class="mw-heading mw-heading3"><h3>Etymology</h3></div>
      <p>Inherited from <span class="etyl">Vulgar Latin</span> <i class="Latn mention" lang="la-vul">*ventāna</i>, from <span class="etyl">Latin</span> <i class="Latn mention" lang="la">ventus</i> <span class="mention-gloss-paren">(</span><span class="mention-gloss-double-quote">“</span><span class="mention-gloss">wind</span><span class="mention-gloss-double-quote">”</span><span class="mention-gloss-paren">)</span>.</p>
      <div class="mw-heading mw-heading3"><h3>Noun</h3></div>`);
    const [group] = historiesFromSectionHtml(data, 'es');
    expect(group?.history.first).toBe('From Vulgar Latin *ventāna, from Latin ventus (“wind”).');
    expect(group?.history.steps).toEqual([
      { language: 'Latin', word: 'ventus', gloss: 'wind' },
      { language: 'Vulgar Latin', word: '*ventāna' },
    ]);
  });

  it('cuts the first sentence at a full stop that ends a sentence, not at an abbreviation', () => {
    expect(firstSentence('From Latin faciō (e.g. faciō > hago). More here.')).toBe('From Latin faciō (e.g. faciō > hago).');
    expect(firstSentence('un- + glauben + -lich')).toBe('un- + glauben + -lich');
  });
});
