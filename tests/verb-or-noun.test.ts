// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { classInSentence } from '../src/app/class-in-sentence';
import { fittingSense, type SenseLine } from '../src/dictionary/sense-fit';
import { loadGrammarLists } from '../src/text/grammar-lists';
import { ANY_BUT_VERB } from '../src/text/verb-or-noun';

/** The class of the word in [brackets]. */
function read(lang: string, sentence: string): string | undefined {
  const [, before = '', word = '', after = ''] = /^(.*)\[(.+)\](.*)$/u.exec(sentence) ?? [];
  return classInSentence(before, lang, word, after);
}

const VERBS: Readonly<Record<string, readonly string[]>> = {
  da: ['De fik mulighed for at [arbejde] hjemme.', 'Udstillingen [varer] til marts.', 'Hun [åbner] en dør.', 'Nu [ved] jeg det.', 'Han [vender] sig om.', 'Jeg [ved] ikke hvorfor.'],
  nb: ['Han [vender] seg mot døra.', 'Familien [kontakter] legen.', 'Hun [åpner] en dør.'],
  sv: ['[Ligg] inte kvar där.', 'Resultatet [visar] att det går.', 'Priset har [ökat] sedan dess.'],
  nl: ['Dan [loop] je naar huis.', 'We [zijn] blij.', 'De mensen [zijn] moe.'],
  es: ['[Miro] por la ventana.', 'Él [cuenta] los días.', '[Cierro] mi libro.'],
  fr: ['Cet article [présente] le parcours.'],
  it: ['[Leggi] il libro.', 'Mi siedo e [guardo] il mare.'],
  pt: ['Ela [conta] os dias.'],
  tr: ['E-postamı [aç].', 'Yedi için alarm [kur].', 'Sesi kontrol [et].'],
  id: ['[Pesankan] saya tiket kereta.', '[Setelkan] radio.'],
};

const OTHERS: Readonly<Record<string, readonly string[]>> = {
  da: ['Han sprang efter [løfte] om hjælp.', 'Hun holdt sit [løfte].', 'De arbejdede [hele] dagen.', 'Der kom nogle [få] gæster.'],
  nb: ['Etter [møtet] gikk de hjem.', 'Det var svært [få] der.'],
  sv: ['Efter [resan] sov hon.', 'Hennes tre [resor] var långa.'],
  nl: ['Deze [onderzoeken] duren lang.', 'Hij viel op de [grond].', 'Hij zoekt [zijn] eigen huis.'],
  de: ['Das [Unternehmen] wächst.', 'Er sucht [sein] Buch.'],
  es: ['Una gota de [sangre] cayó.', 'Cada [ser] vivo respira.', 'Vino con [ayuda].'],
  fr: ["Il pleut dans l'[est] du pays.", "Elle est venue l'[été] dernier."],
  it: ['Un sistema di [leggi] nuove.'],
  pt: ['Ele ficou na [cozinha].'],
};

const VERB_CLASSES = ['verb'];

const COMMANDS: readonly (readonly [string, string])[] = [
  ['da', '[Spil] noget musik.'],
  ['da', '[Slet] min aftale.'],
  ['da', '[Sig] mig det.'],
  ['nb', '«[Legg] boka der», sa hun.'],
  ['sv', '[Öppna] dörren.'],
  ['nl', '[Stuur] een brief.'],
  ['de', '[Frage] deinen Vater.'],
  ['fi', '[Toista] viimeinen lause.'],
  ['es', '¡[Haz] algo!'],
  ['fr', '[Mets] ta veste.'],
  ['it', '[Imposta] la sveglia.'],
  ['pt', '[Procura] outra vez.'],
];

describe('a word that can be a verb and something else, read by the words beside it', () => {
  beforeAll(() => Promise.all([...new Set([...Object.keys(VERBS), ...Object.keys(OTHERS), 'fi'])].map(loadGrammarLists)));

  it.each(Object.entries(VERBS).flatMap(([lang, sentences]) => sentences.map((sentence) => [lang, sentence] as const)))('%s: the verb in "%s"', (lang, sentence) => {
    expect(VERB_CLASSES).toContain(read(lang, sentence));
  });

  it.each(Object.entries(OTHERS).flatMap(([lang, sentences]) => sentences.map((sentence) => [lang, sentence] as const)))('%s: no verb in "%s"', (lang, sentence) => {
    const wordClass = read(lang, sentence);
    expect(wordClass).toBeDefined();
    expect(VERB_CLASSES).not.toContain(wordClass);
  });

  it.each(COMMANDS)('%s: a command at the start of "%s"', (lang, sentence) => {
    expect(read(lang, sentence)).toBe('verb');
  });

  it.each([
    ['it', '[Abito] a Roma.'],
    ['it', 'Non [gioco] più.'],
    ['it', '[Parti] domani?'],
    ['es', '[Trabajo] en un hospital.'],
    ['es', '¿[Cuentas] conmigo?'],
    ['pt', '[Jogo] futebol.'],
    ['pt', '[Gosto] de ti.'],
  ])('%s: "I" or "you" left unsaid in "%s"', (lang, sentence) => {
    expect(read(lang, sentence)).toBe('verb');
  });

  it('reads a noun where a sentence starts with one', () => {
    expect(read('it', '[Lavoro] di gruppo.')).not.toBe('verb');
    expect(read('it', '[Parti] comuni.')).not.toBe('verb');
    expect(read('es', '[Juego] de mesa.')).not.toBe('verb');
    expect(read('pt', '[Trabalho] de casa.')).not.toBe('verb');
  });

  it('reads no command where a noun goes on, or inside a sentence', () => {
    expect(read('da', '[Spil] er sjove.')).not.toBe('verb');
    expect(read('da', 'Det er [slet] ikke sandt.')).not.toBe('verb');
    expect(read('nl', '[Begin] vorig jaar trokken zij weg.')).not.toBe('verb');
    expect(read('da', 'Han vaskede [sig] grundigt.')).not.toBe('verb');
  });

  it('says nothing where the words beside it do not tell, and in other languages', () => {
    expect(read('es', 'La [llama] cada noche.')).toBeUndefined();
    expect(read('it', '[Sale] e pepe.')).toBeUndefined();
    expect(read('tr', 'Karnım [aç].')).toBeUndefined();
    expect(read('tr', 'Tavuk ve [et].')).toBeUndefined();
    expect(read('id', 'Itu [tindakan] baik.')).toBeUndefined();
    expect(read('pl', '[Pada] deszcz.')).toBeUndefined();
  });

  it('keeps the order of the other senses where the word is only known to be no verb', () => {
    const senses: SenseLine[] = [
      { partOfSpeech: 'Verb', text: 'to six' },
      { partOfSpeech: 'Numeral', text: 'six' },
      { partOfSpeech: 'Noun', text: 'a six' },
    ];
    expect(fittingSense(senses, null, ANY_BUT_VERB)).toBe(1);
  });
});
