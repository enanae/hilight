import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { canBeParticiple, isParticipleHere } from '../src/forms/past-or-participle';
import { setFormTable } from '../src/forms/registry';
import { useGrammarLists } from '../src/text/grammar-lists';

const FORMS: Record<string, Record<string, string[]>> = {
  nb: { har: ['ha'], var: ['være'] },
  nl: { heeft: ['hebben'], werd: ['worden'], zijn: ['zijn'] },
  de: { sein: ['sein'], wurde: ['werden'] },
};

/** Whether the word in brackets is the participle. */
function isDone(language: string, sentence: string): boolean {
  const [before = '', rest = ''] = sentence.split('[');
  return isParticipleHere(language, before, rest.slice(rest.indexOf(']') + 1));
}

describe('a past tense and a participle spelled alike (28 Dec 2026)', () => {
  beforeAll(() => {
    for (const [language, forms] of Object.entries(FORMS)) setFormTable(language, { size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => forms[key] ?? null });
    useGrammarLists('nb', 'subject: hun han\nprepositions: i av som\narticles: en et');
    useGrammarLists('nl', 'subject: hij zij\nprepositions: in van\narticles: een de\npersonal: zijn');
    useGrammarLists('en', 'subject: he she you i it');
    useGrammarLists('de', 'subject: er sie\nprepositions: in\narticles: die der\npersonal: sein');
  });
  afterAll(() => Object.keys(FORMS).forEach((language) => setFormTable(language, null)));

  it.each([
    ['nb', 'Hun har [åpnet] døra.'],
    ['nb', 'Døra var ikke [åpnet] ennå.'],
    ['nb', 'Hun sto ved en [åpnet] dør.'],
    ['nl', 'het geld dat hij [verloren] heeft'],
    ['nl', 'de mensen die [verbonden] zijn'],
    ['nl', 'Dat is een [veranderde] wereld.'],
    ['de', 'das Haus wurde [verkauft]'],
    ['en', 'I have [performed] here before.'],
    ['en', 'The river can be easily [crossed].'],
    ['en', 'Have you [opened] it?'],
    ['en', "She'd never [asked]."],
    ['en', 'their [adopted] country'],
    ['en', 'a plan [rejected] by all'],
    ['en', '[Opened] in 1990, the bridge is still used.'],
  ])('%s: "done" in "%s"', (language, sentence) => expect(isDone(language, sentence)).toBe(true));

  it.each([
    ['nb', 'Hun [åpnet] døra.'],
    ['nb', 'Det var kaldt, og hun [åpnet] døra.'],
    ['nb', 'I 1999 [behandlet] retten saken.'],
    ['nl', 'Plotseling [veranderde] het weer.'],
    ['nb', 'Aguero, som [brukte] høyre fot'],
    ['nl', 'De aanvaller [gebruikte] zijn eerste kans.'],
    ['de', 'Sein Sohn [erbaute] das Schloss.'],
    ['en', 'She [opened] the door.'],
    ['en', 'The man who was here [opened] the door.'],
    ['en', 'In 1887 [earned] his degree.'],
    ['en', 'It is late, and he quickly [closed] it.'],
    ['fr', 'Il a [ouvert] la porte.'], // no rule for this language
  ])('%s: "did" in "%s"', (language, sentence) => expect(isDone(language, sentence)).toBe(false));

  it('knows a participle by its name in the tables, with an ending before a noun', () => {
    const forms = [{ form: 'demonstreret', label: 'past participle' }, { form: 'gikk', label: 'past' }];
    expect(canBeParticiple('da', forms, 'demonstreret')).toBe(true);
    expect(canBeParticiple('da', forms, 'demonstrerede')).toBe(true);
    expect(canBeParticiple('da', forms, 'gikk')).toBe(false);
  });
});
