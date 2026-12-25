// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { pronominalSenses, pronounBefore } from '../src/dictionary/pronominal';
import { entryWithPronominal } from '../src/app/pronominal-senses';
import type { Definition, DictionaryEntry } from '../src/types';

const form = (word: string, text: string, lemma: string, own: Definition[] = []): DictionaryEntry => ({
  word,
  phonetic: '',
  definitions: [...own, { partOfSpeech: 'Verb', text, formOf: true, lemma }],
});
const acuerdo = form('acuerdo', 'first-person singular present indicative of acordar', 'acordar', [{ partOfSpeech: 'Noun', text: 'agreement' }]);
const puso = form('puso', 'third-person singular preterite indicative of poner', 'poner');
const vas = form('vas', 'second-person singular present indicative of ir', 'ir');
const estropee = form('estropee', 'first/third-person singular present subjunctive of estropear', 'estropear');

describe('a pronoun of the verb\'s own person before it (10 Dec 2026)', () => {
  it('makes the verb pronominal: me acuerdo, te vas, se puso, se lo puso, no nos quedamos', () => {
    expect(pronounBefore('es', 'No me', acuerdo)).toEqual({ form: 'acordarse', needsTranslation: false });
    expect(pronounBefore('es', '¿Ya te', vas)).toEqual({ form: 'irse', needsTranslation: false });
    expect(pronounBefore('es', 'Dudley se', puso)).toEqual({ form: 'ponerse', needsTranslation: true });
    const contaba = form('contaba', 'first/third-person singular imperfect indicative of contar', 'contar');
    expect(pronounBefore('es', 'También me', contaba)).toEqual({ form: 'contarse', needsTranslation: true });
    expect(pronounBefore('es', 'Dudley se lo', puso)).toEqual({ form: 'ponerse', needsTranslation: true });
    const quedamos = form('quedamos', 'first-person plural present indicative of quedar', 'quedar');
    expect(pronounBefore('es', 'No nos', quedamos)?.form).toBe('quedarse');
  });

  it('leaves a pronoun of another person alone: "que él te estropee" is te "you", estropear as ever', () => {
    expect(pronounBefore('es', 'mamá no dejará que él te', estropee)).toBeNull();
    expect(pronounBefore('es', 'Harry me', puso)).toBeNull();
    expect(pronounBefore('es', 'Dudley', puso)).toBeNull();
  });

  it('works the same in Italian, Portuguese and French; French nous and vous count only doubled', () => {
    const ricordo = form('ricordo', 'first-person singular present indicative of ricordare', 'ricordare');
    expect(pronounBefore('it', 'Non mi', ricordo)?.form).toBe('ricordarsi');
    const lembro = form('lembro', 'first-person singular present indicative of lembrar', 'lembrar');
    expect(pronounBefore('pt', 'Eu me', lembro)?.form).toBe('lembrar-se');
    const souviens = form('souviens', 'first/second-person singular present indicative of souvenir', 'souvenir');
    expect(pronounBefore('fr', 'Je me', souviens)?.form).toBe('se souvenir');
    const appelle = form('appelle', 'first/third-person singular present indicative of appeler', 'appeler');
    expect(pronounBefore('fr', "Il s'", appelle)?.form).toBe("s'appeler");
    const parlez = form('parlez', 'second-person plural present indicative of parler', 'parler');
    expect(pronounBefore('fr', 'Vous', parlez)).toBeNull();
    expect(pronounBefore('fr', 'Vous vous', parlez)?.form).toBe('se parler');
  });
});

describe('the pronominal verb\'s senses first', () => {
  const reflexive = (text: string): Definition => ({ partOfSpeech: 'Verb', text, labels: ['reflexive'] });
  const poner: Definition[] = [{ partOfSpeech: 'Verb', text: 'to put, to place' }, reflexive('to become, to get')];
  const ponerse: DictionaryEntry = { ...form('ponerse', 'reflexive of poner', 'poner'), lemmaDefinitions: poner };

  it('are its own lines and its dictionary form\'s lines labelled reflexive', () => {
    expect(pronominalSenses(ponerse).map((d) => d.text)).toEqual(['to become, to get']);
  });

  it('go first for me, te, nos and os, whatever the translation', () => {
    const entry = { ...acuerdo, lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to agree' }] };
    const steered = entryWithPronominal(entry, { senses: [reflexive('to remember')], needsTranslation: false }, null);
    expect(steered.lemmaDefinitions?.map((d) => d.text)).toEqual(['to remember', 'to agree']);
    expect(steered.definitions).toBe(entry.definitions);
  });

  it('go first for se only when the translation fits one of them (se may be passive: "se vende")', () => {
    const entry = { ...puso, lemmaDefinitions: poner };
    const senses = { senses: pronominalSenses(ponerse), needsTranslation: true };
    const red = { whole: 'Dudley said, getting red.', own: ['getting'], to: 'en' };
    expect(entryWithPronominal(entry, senses, red).lemmaDefinitions?.[0]?.text).toBe('to become, to get');
    expect(entryWithPronominal(entry, senses, null)).toBe(entry);
    const put = { whole: 'He put it on the table.', own: ['put'], to: 'en' };
    expect(entryWithPronominal(entry, senses, put)).toBe(entry);
  });

  it('go first among the verb\'s own senses when Practice asks the verb itself ("la serpiente se deslizaba")', async () => {
    const deslizar: DictionaryEntry = {
      word: 'deslizar',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Verb', text: 'to slide' },
        { partOfSpeech: 'Verb', text: 'to slip (to give discreetly)' },
        reflexive('to glide'),
        reflexive('to slip, to slither'),
      ],
    };
    const deslizarse = { ...form('deslizarse', 'reflexive of deslizar', 'deslizar'), lemmaDefinitions: deslizar.definitions };
    const senses = { senses: pronominalSenses(deslizarse), needsTranslation: true };
    const slipped = { whole: 'As the snake slipped in front of him...', own: ['slipped'], to: 'en' };
    const steered = entryWithPronominal(deslizar, senses, slipped);
    expect(steered.definitions.map((d) => d.text)).toEqual(['to glide', 'to slip, to slither', 'to slide', 'to slip (to give discreetly)']);
    const { entryFittingSentence } = await import('./helpers/entry-fitting-sentence');
    expect(entryFittingSentence(steered, slipped).definitions[0]?.text).toBe('to slip, to slither');
  });
});
