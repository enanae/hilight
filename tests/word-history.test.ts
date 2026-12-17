import { describe, expect, it, vi } from 'vitest';
import { firstSentence, historiesFromSectionHtml, historyFor, readableHistory } from '../src/dictionary/wiktionary-history';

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

  it('gives nothing for a form whose history only sends the reader to its dictionary form', () => {
    const data = section(
      '<div class="mw-heading mw-heading3"><h3>Etymology</h3></div><p>See the etymology of the corresponding lemma form.</p>' +
        '<div class="mw-heading mw-heading3"><h3>Noun</h3></div><ol><li>plural of طير</li></ol>',
    );
    expect(historiesFromSectionHtml(data, 'ar')).toEqual([]);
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

describe('fetching a word history', () => {
  it('takes the history of the spelling a page sends the reader to, when the page tells none (出来る: see できる)', async () => {
    const { fetchWordHistory } = await import('../src/dictionary/word-history');
    const pages: Record<string, string> = {
      出来る:
        '<h2 id="Japanese">Japanese</h2><div class="mw-heading mw-heading3"><h3>Etymology 1</h3></div>' +
        '<table class="wikitable ja-see"><tbody><tr><td><b>see</b></td></tr><tr><td><table><tbody><tr><td>【<a href="/wiki/x" title="できる">できる</a>】</td><td><dl><dd><span>[verb]</span> to be able to</dd></dl></td></tr></tbody></table></td></tr></tbody></table>',
      できる: '<h2 id="Japanese">Japanese</h2><div class="mw-heading mw-heading3"><h3>Etymology</h3></div><p>From Middle Japanese いでく.</p><div class="mw-heading mw-heading3"><h3>Verb</h3></div><ol><li>to be able to</li></ol>',
    };
    vi.stubGlobal('fetch', async (input: string) => {
      const url = new URL(String(input));
      const page = url.searchParams.get('page') ?? '';
      const body =
        url.searchParams.get('prop') === 'sections'
          ? { parse: { sections: [{ toclevel: 1, level: '2', line: 'Japanese', number: '1', index: '1', anchor: 'Japanese' }] } }
          : section(pages[page] ?? '');
      return new Response(JSON.stringify(body));
    });
    const answer = await fetchWordHistory('ja', '出来る');
    vi.unstubAllGlobals();
    expect(answer.kind === 'found' && answer.groups[0]?.history.first).toBe('From Middle Japanese いでく.');
  });
});

describe('a long chain of borrowings, read as steps whatever the markup (azabache, Ane 10 Dec)', () => {
  const SENTENCE =
    'Borrowed from Andalusian Arabic سبج (sabáj), from Arabic سَبَج (sabaj), borrowed from Middle Persian špk\' (/šabag/), from šp (/šab/), from Proto-Iranian *xšáfš, from Proto-Indo-European *kʷséps.';
  const OLDEST_FIRST = ['Proto-Indo-European *kʷséps', 'Proto-Iranian *xšáfš', 'Middle Persian šp', "Middle Persian špk'", 'Arabic سَبَج', 'Andalusian Arabic سبج'];
  const named = (steps: { language: string; word: string }[] | undefined) => steps?.map((s) => `${s.language} ${s.word}`);
  const etyl = (name: string) => `<span class="etyl"><a href="https://en.wikipedia.org/wiki/${name}" class="extiw">${name}</a></span>`;
  const wiki = (name: string) => `<a href="https://en.wikipedia.org/wiki/${name}" class="extiw" title="w:${name}">${name}</a>`;
  const mention = (lang: string, word: string, tr?: string) =>
    `<i class="mention" lang="${lang}">${word}</i>${tr ? ` <span class="mention-gloss-paren">(</span><span class="tr Latn">${tr}</span><span class="mention-gloss-paren">)</span>` : ''}`;

  it('reads the steps when the sentence sits inside a wrapper, not at the top of the paragraph', () => {
    const html = `<h3>Etymology</h3><p><span class="etym-wrapper"><a href="/wiki/Appendix:Glossary#borrowing">Borrowed</a> from ${etyl('Andalusian Arabic')} ${mention('xaa', 'سبج', 'sabáj')}, from ${etyl('Arabic')} ${mention('ar', 'سَبَج', 'sabaj')}, borrowed from ${etyl('Middle Persian')} ${mention('pal', "špk'")} (/šabag/), from ${mention('pal', 'šp')} (/šab/), from ${etyl('Proto-Iranian')} ${mention('ira-pro', '*xšáfš')}, from ${etyl('Proto-Indo-European')} ${mention('ine-pro', '*kʷséps')}.</span></p><h3>Noun</h3>`;
    const [group] = historiesFromSectionHtml(section(html), 'es');
    expect(named(group?.history.steps)).toEqual(OLDEST_FIRST);
    expect(group?.history.steps.at(-1)?.reading).toBe('sabáj');
    expect(group?.history.steps[0]?.reading).toBeUndefined();
  });

  it('takes a link to Wikipedia as the language name when the page has no language label', () => {
    const html = `<h3>Etymology</h3><p>Borrowed from ${wiki('Andalusian Arabic')} ${mention('xaa', 'سبج')}, from ${wiki('Arabic')} ${mention('ar', 'سَبَج')}, borrowed from ${wiki('Middle Persian')} ${mention('pal', "špk'")}, from ${mention('pal', 'šp')}, from ${wiki('Proto-Iranian')} ${mention('ira-pro', '*xšáfš')}, from ${wiki('Proto-Indo-European')} ${mention('ine-pro', '*kʷséps')}.</p><h3>Noun</h3>`;
    const [group] = historiesFromSectionHtml(section(html), 'es');
    expect(named(group?.history.steps)).toEqual(OLDEST_FIRST);
  });

  it('reads the steps from the words of the sentence when the page marks none', () => {
    const [group] = historiesFromSectionHtml(section(`<h3>Etymology</h3><p>${SENTENCE}</p><h3>Noun</h3>`), 'es');
    expect(named(group?.history.steps)).toEqual(OLDEST_FIRST);
    expect(group?.history.steps.find((s) => s.word === 'šp')?.reading).toBe('/šab/');
  });

  it('draws nothing from words that do not read as a chain', () => {
    const [group] = historiesFromSectionHtml(section('<h3>Etymology</h3><p>Of uncertain origin, perhaps from a dialect word.</p><h3>Noun</h3>'), 'es');
    expect(group?.history.steps).toEqual([]);
  });

  it('keeps a word mentioned after the first sentence out of the steps', () => {
    const html = `<h3>Etymology</h3><p>From ${etyl('Latin')} ${mention('la', 'facere')}. Compare ${etyl('Italian')} ${mention('it', 'fare')}, from the same.</p><h3>Verb</h3>`;
    const [group] = historiesFromSectionHtml(section(html), 'es');
    expect(named(group?.history.steps)).toEqual(['Latin facere']);
  });
});

describe('a reconstructed old pronunciation is left out of the history shown (Ane, 17 Dec 2026)', () => {
  it('drops "(OC *…)" and its kind', () => {
    expect(readableHistory('Originally particularly used for the Yellow River, with other rivers known as 水 (OC *qʰʷljil?).')).toBe(
      'Originally particularly used for the Yellow River, with other rivers known as 水.',
    );
    expect(readableHistory('From Middle Chinese 河 (MC ɦɑ), from Old Chinese (Baxter–Sagart: *[g]ˤaj).')).toBe('From Middle Chinese 河, from Old Chinese.');
  });

  it('keeps brackets that say something', () => {
    expect(readableHistory('From Latin ventus (“wind”).')).toBe('From Latin ventus (“wind”).');
  });
});
