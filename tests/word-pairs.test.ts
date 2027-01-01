// @vitest-environment node
// All forms of a word have one level, and so have two words for a man and a woman that differ only in the ending;
// different words have a level each, in every language (src/forms/word-pairs.ts), on the real tables of forms.
import { gunzipSync, strFromU8 } from 'fflate';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FormsManifest } from '../src/forms/download';
import { lookUpForms } from '../src/forms/registry';
import { followedByLevels, joinTables, parseFormTable, type FormTable } from '../src/forms/table';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { NO_PAIRS, parseWordPairs, withWordPairs } from '../src/forms/word-pairs';
import { createFormStore } from '../src/phrases/forms';
import { loadGrammarLists } from '../src/text/grammar-lists';

const ROOT = new URL('../', import.meta.url);
const text = (path: string) => readFileSync(new URL(path, ROOT), 'utf8') as string;
const MANIFEST = JSON.parse(text('public/forms/tables.json')) as FormsManifest;
const LANGUAGES = readdirSync(new URL('src/forms/pairs/', ROOT)).map((file) => file.slice(0, -'.txt'.length));

const pairsOf = (language: string) => parseWordPairs(text(`src/forms/pairs/${language}.txt`));

function realTable(language: string): FormTable {
  const files = MANIFEST.languages[language]!.files.map(({ path }) => parseFormTable(strFromU8(gunzipSync(new Uint8Array(readFileSync(new URL(`public/forms/${path}`, ROOT)) as ArrayLike<number>)))));
  return followedByLevels(tableInUse(joinTables(files), language, parseUsualForms(text(`src/forms/usual/${language}.txt`)), pairsOf(language)));
}

/** The word whose level each of these shows. */
const followed = (language: string, words: readonly string[]) => {
  const table = realTable(language);
  return words.map((word) => {
    const answer = lookUpForms(table, language, word)!;
    return answer.candidates[0] ?? answer.self;
  });
};

describe('all forms of a word have one level', () => {
  it.each([
    ['en', ['written', 'wrote', 'writes'], 'write'],
    ['en', ['better', 'best'], 'good'],
    ['sv', ['skriven', 'skrivet', 'skrivna', 'skrev'], 'skriva'],
    ['sv', ['större', 'störst', 'största'], 'stor'],
    ['nb', ['bedre', 'best', 'beste'], 'god'],
    ['da', ['flere', 'flest', 'fleste'], 'mange'],
    ['nl', ['liever', 'liefst'], 'graag'],
    ['de', ['geschlossen', 'geschlossene', 'geschlossenen', 'schließt'], 'schließen'],
    ['de', ['mich', 'mir'], 'ich'],
    ['es', ['gran', 'grandes'], 'grande'],
    ['it', ['fatta', 'fatte'], 'fare'],
    ['fr', ['meilleur', 'meilleure', 'meilleures'], 'bon'],
    ['pt', ['melhor', 'melhores'], 'bom'],
    ['pl', ['mnie', 'mi', 'mną'], 'ja'],
    ['ru', ['мне', 'меня', 'мной'], 'я'],
    ['ru', ['закрыта', 'закрыты', 'закрыл'], 'закрыть'],
    ['uk', ['найбільший', 'найбільшого'], 'великий'],
    ['fi', ['minut', 'minulle', 'minusta'], 'minä'],
    ['tr', ['bana', 'beni', 'benden'], 'ben'],
    ['tr', ['ona', 'onu'], 'o'],
    ['hi', ['कर', 'करता'], 'करना'],
    ['id', ['terendah'], 'rendah'],
  ])('%s: %j have the level of %s', async (language, words, word) => {
    await loadGrammarLists(language);
    expect(new Set(followed(language, words))).toEqual(new Set([word]));
  });

  it.each([
    ['en', ['developer', 'develop'], ['developer', 'develop']],
    ['de', ['bekannt', 'bekannten', 'bekennen'], ['bekannt', 'bekannt', 'bekennen']],
    // The dictionary calls these "agent noun of fahren", "verbal noun of anziehen".
    ['de', ['Fahrerin', 'Fahrern', 'Lehrerinnen', 'Anzüge', 'fährt'], ['Fahrer', 'Fahrer', 'Lehrer', 'Anzug', 'fahren']],
    ['sv', ['pressningen', 'liggaren', 'pressade'], ['pressning', 'liggare', 'pressa']],
    ['en', ['drawers', 'drew'], ['drawer', 'draw']],
    ['fr', ['étonnante', 'étonner'], ['étonnant', 'étonner']],
    ['ru', ['его', 'тома'], ['его', 'том']],
    ['fi', ['vanhemmat', 'hän', 'he'], ['vanhempi', 'hän', 'he']],
    ['nl', ['scholen'], ['school']],
  ])('%s: %j are words of their own, %j', async (language, words, expected) => {
    await loadGrammarLists(language);
    expect(followed(language, words)).toEqual(expected);
  });
});

describe('words for a man and a woman', () => {
  it.each(LANGUAGES)('each line of the %s list holds in its table', (language) => {
    const { partners, own } = pairsOf(language);
    const table = realTable(language);
    const wrong = [...partners, ...own].filter(([word, expected]) => table.candidates(word)?.[0] !== expected);
    expect(wrong).toEqual([]);
    // A partner whose own level another word has would leave the two apart.
    expect([...partners.values()].filter((partner) => partners.has(partner.toLowerCase()))).toEqual([]);
  });

  it.each([
    ['es', ['niña', 'niñas', 'niños'], 'niño'],
    ['fr', ['amie', 'amies'], 'ami'],
    ['pt', ['menina', 'meninas'], 'menino'],
    ['hi', ['लड़की', 'लड़कियों'], 'लड़का'],
    ['uk', ['студентка', 'студентки'], 'студент'],
    ['de', ['spieler', 'spielerin'], 'Spieler'],
  ])('%s: %j have the level of %s', (language, words, partner) => {
    expect(new Set(followed(language, words))).toEqual(new Set([partner]));
  });

  it('brother and sister have a level each, and so have their forms', () => {
    expect(followed('hi', ['भाई', 'भाइयों', 'बहन', 'बहनें'])).toEqual(['भाई', 'भाई', 'बहन', 'बहन']);
    expect(followed('hi', ['पति', 'पत्नी', 'धरती', 'झाड़ियों'])).toEqual(['पति', 'पत्नी', 'धरती', 'झाड़ी']);
    expect(followed('pt', ['rei', 'rainha', 'rainhas'])).toEqual(['rei', 'rainha', 'rainha']);
  });

  it('a word put under another stays a dictionary form, so that a level saved under it is kept', () => {
    const table = withWordPairs(parseFormTable('#hilight-forms 1 lemma-edits\nniña 4s\nniño 4s\n'), parseWordPairs('niña niño\ngarotinha garotinho\n'));
    expect(table.candidates('niña')).toEqual(['niño', 'niña']);
    expect(table.candidates('garotinha')).toEqual(['garotinho', 'garotinha']);
    expect(table.formsOf('niño')).toEqual(['niños', 'niña', 'niñas']);
  });

  it('looking a word up changes nothing: "mich" keeps the level of ich, unless it has been given one of its own', async () => {
    const table = followedByLevels(tableInUse(parseFormTable('#hilight-forms 1 lemma-edits\nich 3mich|0 3mir|0\n'), 'de', new Map(), parseWordPairs('mich ich\nmir ich\nbesser gut')));
    const tables = { answer: (language: string, word: string) => lookUpForms(table, language, word), formsOf: (_language: string, form: string) => table.formsOf(form), subscribe: () => () => {} };
    // "mir" was looked up on an earlier day, found to be its own word, and given a level.
    const store = createFormStore({ read: async () => new Map([['mir', 'mir']]), write: async () => {}, tables, readings: { read: () => new Map(), add: () => {} } });
    store.useSaved({ isSaved: (_language, word) => word === 'mir', showsLevelOf: () => undefined });
    await store.load('de');
    store.learn('de', 'mich', 'mich');
    store.learn('de', 'besser', 'bessern');
    expect(['mich', 'besser', 'mir'].map((word) => store.formOf('de', word))).toEqual(['ich', 'gut', 'mir']);
  });

  it('only levels follow the partner: "niñas" is still looked up as niña', () => {
    const table = tableInUse(parseFormTable('#hilight-forms 1 lemma-edits\nniña 4s\nniño 4s\n'), 'es', new Map(), parseWordPairs('niña niño'));
    expect(table.candidates('niñas')).toEqual(['niña']);
    expect(followedByLevels(table).candidates('niñas')).toEqual(['niño', 'niña']);
  });

  it('a language without a list has its table as it is', () => {
    const table = parseFormTable('#hilight-forms 1 lemma-edits\ndør 0a\n');
    expect(withWordPairs(table, NO_PAIRS)).toBe(table);
  });
});
