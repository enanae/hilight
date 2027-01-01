// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { classInSentence } from '../src/app/class-in-sentence';
import { fittingSense, type SenseLine } from '../src/dictionary/sense-fit';
import { loadGrammarLists } from '../src/text/grammar-lists';
import { ADJECTIVE_BEFORE_VERB } from '../src/text/degree-words';
import { ANY_BUT_VERB, OBJECT_PRONOUN } from '../src/text/verb-or-noun';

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
  es: ['[Contesta] a tu madre.', 'Él [cuenta] los días.', '[Cierro] mi libro.', '[Vino] a la banda en 2010.', '[Reserva] un boleto.'],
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
  ['pt', '[Liga] a luz.'],
  ['pt', '[Toca] o sino.'],
  ['es', '[Tira] la pelota.'],
];

describe('a word that can be a verb and something else, read by the words beside it', () => {
  beforeAll(() => Promise.all([...new Set([...Object.keys(VERBS), ...Object.keys(OTHERS), 'fi', 'uk', 'pl', 'hi'])].map(loadGrammarLists)));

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

  it.each([
    ['fr', '[Écoute]-moi.'],
    ['fr', '[Lave]-toi les mains.'],
    ['pt', '[Conta]-me tudo.'],
    ['tr', 'Masaya [koy].'],
    ['tr', 'Arabaya [bin].'],
    ['tr', 'Yemeğini [ye].'],
    ['hi', 'बच्चे [खेल] रहे हैं।'],
    ['hi', 'उन्होंने एक साक्षात्कार में टिप्पणी [की]।'],
    ['hi', 'इस साल उसने बहुत मेहनत [की] है।'],
    ['hi', 'मैं [सोना] चाहता हूँ।'],
    ['hi', 'मुझे पानी [दो]।'],
  ])('%s: the verb of an everyday sentence, "%s"', (lang, sentence) => {
    expect(read(lang, sentence)).toBe('verb');
  });

  it.each([
    ['nb', '[Møtet] av familien på stasjonen.', undefined],
    ['pl', '[Ustaw] budzik na szóstą.', 'verb'],
    ['da', 'De har en stor [have].', 'noun'],
    ['hi', 'इस शहर [की] सड़कें चौड़ी हैं।', undefined],
    ['hi', 'उस कंपनी [की] "नई योजना" पर बात हुई।', undefined],
    ['da', 'Må jeg [have] vand?', 'verb'],
    ['da', 'Hvordan er [vejret]?', 'adjective'],
    ['sv', 'Maten är [kall].', 'adjective'],
    ['nb', 'En bonde ble [angrepet].', 'verb'],
    ['tr', 'Haberleri [özetle].', 'verb'],
    ['tr', 'Bir masa [ayırt].', 'verb'],
    ['tr', 'Ekrana [dokun].', 'verb'],
    ['fi', '[Varaa] pöytä kahdelle.', 'verb'],
    ['ar', '[شغل] الموسيقى.', 'verb'],
    ['ar', '[قول] نكتة.', 'verb'],
    ['fi', 'Tuolla on [tilaa].', undefined],
    ['pl', '[Bądź] cicho!', 'verb'],
    ['hi', 'आवाज़ [घटा] दो।', 'verb'],
    ['pt', 'Eu [como] pão.', 'verb'],
    ['pt', 'Mostra-me [como].', 'adverb'],
    ['hi', 'दरवाज़ा बंद [कर] दो।', 'verb'],
    ['hi', 'वह सोच [कर] बोला।', undefined],
    ['hi', 'मैं फ़ोन [भूल] गया।', 'verb'],
    ['hi', 'मैं [खाना] चाहता हूँ।', 'verb'],
    ['hi', '[खाना] अच्छा है।', undefined],
    ['fi', 'Se on [tosi].', 'adjective'],
    ['es', 'Ayer [fui] al mercado.', 'verb'],
    ['es', 'Se [fue] temprano.', 'verb'],
    ['es', '[Fue] muy feliz.', 'auxiliary'],
    ['pt', 'Ela [foi] embora.', 'verb'],
    ['pt', 'Ela foi [embora].', 'adverb'],
    ['pt', 'A chegada [foi] às dez.', 'auxiliary'],
    ['pt', '[Embora] chova, vou.', undefined],
    ['de', '[Warte] auf mich!', 'verb'],
    ['de', 'Auf der [Warte].', 'noun or number'],
    ['de', '[Reich] mir das Salz.', 'verb'],
    ['fi', '[Tosi] hyvä.', undefined],
    ['en', 'You [did] that on purpose!', 'verb'],
    ['en', '[Did] that hurt?', undefined],
    ['en', 'They [had] to do all their work.', 'verb'],
    ['en', 'My hair [has] burned.', 'auxiliary'],
    ['en', 'And [as] he slept, it rained.', 'conjunction'],
    ['en', 'He ran as far [as] he could.', 'adverb'],
    ['en', 'She walked [past] him.', 'preposition'],
    ['en', 'He made a very [long] handle.', 'adjective'],
    ['en', 'Soon the holidays were [over].', 'adverb'],
    ['en', 'The men will dig a [well].', 'noun'],
    ['tr', 'Beni [sonra] ara.', 'adverb'],
    ['tr', 'Yemekten [sonra] gel.', undefined],
    ['tr', '[Geçen] yıl geldi.', undefined],
    ['tr', '[Geçen] arabaları saydılar.', 'verb'],
    ['tr', '[Yaz] tatilinde.', 'noun'],
    ['tr', '[Yemek] çok güzel.', 'noun'],
    ['tr', '[Yemek] istiyorum.', undefined],
    ['da', 'Jeg vil en dag [have] en hund.', 'verb'],
    ['da', 'De har en [have].', 'noun'],
    ['nl', 'Daarna in een [meer] uitgebreide versie.', 'adverb'],
    ['nl', 'De [meer] bescheiden variant.', 'adverb'],
    ['es', 'Vivo [solo].', 'adjective'],
    ['es', 'El baño está [ocupado].', ADJECTIVE_BEFORE_VERB],
    ['es', 'He [cerrado] la puerta.', 'verb'],
    ['pt', 'Já tinha [fechado] a porta.', 'verb'],
    ['pt', 'Tem [cuidado]!', 'noun'],
    ['fr', 'La porte est [fermée].', ADJECTIVE_BEFORE_VERB],
    ['fr', 'La porte est [fermée] par le vent.', undefined],
    ['it', 'Sono [occupato].', ADJECTIVE_BEFORE_VERB],
    ['it', 'Sei [detenuti].', undefined],
    ['es', 'El libro es [aburrido].', ADJECTIVE_BEFORE_VERB],
    ['it', 'Il film è [iniziato].', undefined],
    ['es', 'Está [arriba].', 'adverb'],
    ['pt', 'Está [demasiado] quente.', 'adverb'],
    ['hi', 'मैं [बस] से जाता हूँ।', 'noun'],
  ])('%s: the class of an everyday word in "%s"', (lang, sentence, wordClass) => {
    expect(read(lang, sentence)).toBe(wordClass);
  });

  it('leaves the Hindi words with two meanings as they are where nothing beside them tells', () => {
    for (const sentence of ['[बस] एक मिनट।', '[दो] बच्चे आए।']) expect(read('hi', sentence)).toBeUndefined();
  });

  it('reads a noun where a sentence starts with one', () => {
    expect(read('es', '[Desayuno] a las ocho.')).not.toBe('verb');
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

  it('tells Danish at and Swedish att before an infinitive, "to", from "that"', () => {
    expect(read('da', 'Jeg kan lide [at] læse.')).toBe('particle');
    expect(read('da', 'Prøv [at] ikke falde.')).toBe('particle');
    expect(read('da', 'Hun så ikke, [at] Kanin var der.')).toBeUndefined();
    expect(read('da', 'Hun sagde, [at] pengene var væk.')).toBeUndefined();
    expect(read('sv', 'Jag gillar [att] läsa.')).toBe('particle');
    expect(read('sv', 'Det är svårt [att] gå.')).toBe('particle');
    expect(read('sv', 'Hon sa [att] flickorna sov.')).toBeUndefined();
    expect(read('sv', 'Hon sa [att] jag sov.')).toBeUndefined();
  });

  it('tells the uses of small words that two classes share: Portuguese se and foi, Italian lo and sei, French puis', () => {
    expect(read('pt', 'Ela está esticando-[se].')).toBe('pronoun');
    expect(read('pt', 'O homem que [se] chama Pedro.')).toBe('pronoun');
    expect(read('pt', '[Se] ele vier, eu fico.')).toBe('conjunction');
    expect(read('pt', 'Não sei [se] ele vem.')).toBe('conjunction');
    expect(read('pt', 'O Coelho [foi] procurar o Fogo.')).toBe('verb');
    expect(read('pt', 'Ele [foi] professor.')).toBe('auxiliary');
    expect(read('it', '[Lo] hai fatto apposta!')).toBe(OBJECT_PRONOUN);
    expect(read('it', '[Lo] zio dorme.')).toBeUndefined();
    expect(read('it', 'Cinque impala e [sei] facoceri.')).toBe('numeral');
    expect(read('it', 'Tu [sei] gentile.')).toBeUndefined();
    expect(read('fr', 'À qui [puis]-je lire ?')).toBe('verb');
    expect(read('fr', 'Il mange, [puis] il dort.')).toBeUndefined();
  });

  it('tells German "when", "so that" and "while" from "as", "with it" and "during"', () => {
    expect(read('de', '[Als] ich kam, schlief er.')).toBe('conjunction');
    expect(read('de', 'Sie benutzt es [als] Waffe.')).toBe('preposition');
    expect(read('de', 'Er ist größer [als] ich.')).toBe('preposition');
    expect(read('de', 'Komm her, [damit] du es siehst.')).toBe('conjunction');
    expect(read('de', 'Er spielt [damit].')).toBe('adverb');
    expect(read('de', '[Während] er schlief, las ich.')).toBe('conjunction');
    expect(read('de', '[Während] des Krieges blieb er.')).toBeUndefined();
  });

  it('tells the Scandinavian "who", "as", "if" and "even" apart, and Danish "there"', () => {
    expect(read('da', 'Manden, [der] bor her, er rar.')).toBe('pronoun');
    expect(read('da', 'Jeg tror, at [der] er kaffe.')).toBe('adverb');
    expect(read('nb', 'Hun [som] bor her, er lege.')).toBe('pronoun');
    expect(read('da', 'Han arbejder [som] en gal.')).toBe('conjunction');
    expect(read('sv', 'Hon arbetar [som] lärare.')).toBe('conjunction');
    expect(read('nb', 'Jeg vet ikke [om] han kommer.')).toBe('conjunction');
    expect(read('nb', 'Vi snakker [om] været.')).toBeUndefined();
    expect(read('da', '[Om] baggrunden sagde han intet.')).toBeUndefined();
    expect(read('sv', '[Om] klockan är fem går vi.')).toBe('conjunction');
    expect(read('sv', 'Fråga [var] och hur.')).not.toBe('determiner');
    expect(read('nb', '[Selv] om det regner, går han.')).toBe('adverb');
    expect(read('da', 'Han gjorde det [selv].')).not.toBe('adverb');
  });

  it('tells Dutch "than" from "then", and "at" from "to"', () => {
    expect(read('nl', 'Hij is groter [dan] ik.')).toBe('conjunction');
    expect(read('nl', 'Wat is [dan] de prijs?')).toBe('adverb');
    expect(read('nl', 'Dat zijn belangrijker zaken op aarde [dan] geld.')).toBe('conjunction');
    expect(read('nl', 'Er zijn meer mensen, [dan] gaan we weg.')).toBe('adverb');
    expect(read('nl', 'Zij gaan [om] het huis te herstellen.')).toBeUndefined();
    expect(read('nl', '[Dan] gaan we naar huis.')).toBe('adverb');
    expect(read('nl', 'Wij komen [om] drie uur.')).toBe('preposition');
    expect(read('nl', 'Wij komen [om] 8 uur.')).toBe('preposition');
    expect(read('nl', 'Hij werkt [om] te leven.')).toBeUndefined();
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

describe('small words of two uses in the starter books (28 Dec 2026)', () => {
  it.each([
    ['de', 'Hase zog los, [um] Feuer zu suchen.', 'conjunction'],
    ['de', 'Er kam, [um] das Haus anzusehen.', 'conjunction'],
    ['en', 'That is what we’ll [do], said some.', 'verb'],
    ['en', 'She wondered what to [do] with this child.', 'verb'],
    ['sv', 'De [var] tvungna att göra det.', 'verb'],
    ['sv', 'De fick [var] sin bok.', 'determiner'],
    ['sv', 'Jag vet inte [var] han är.', 'adverb'],
    ['sv', 'Fråga honom [var] och hur.', 'adverb'],
    ['sv', 'Vad det än [var] hade han glömt det.', 'verb'],
    ['sv', 'Då [var] han glad.', 'verb'],
    ['sv', 'Ungefär [var] tionde bil är röd.', 'determiner'],
    ['sv', 'Fem impalor och [sex] vårtsvin.', 'numeral'],
    ['it', 'Dobbiamo cambiare [le] nostre vite.', 'article'],
    ['it', 'Asino [lo] guardò negli occhi.', OBJECT_PRONOUN],
    ['fr', 'Mes [si] beaux poils !', 'adverb'],
  ])('%s %s', (lang, sentence, wordClass) => expect(read(lang, sentence)).toBe(wordClass));

  it('says nothing where the words beside it do not tell', () => {
    expect(read('de', 'Er ging [um] das Haus.')).not.toBe('conjunction');
    expect(read('de', 'Sie begann, sich [um] die Kinder zu kümmern.')).not.toBe('conjunction');
    expect(read('it', 'Non [le] piace il pane.')).not.toBe('article');
  });

  it('chooses among the senses of a sure class alone, whatever the translation names', () => {
    const lo: SenseLine[] = [
      { text: 'the', partOfSpeech: 'Article', ownSense: true },
      { text: 'him, it', partOfSpeech: 'Pronoun', ownSense: true },
    ];
    const translation = { whole: 'Donkey looked the man in the eyes.', own: ['the'], to: 'en' };
    expect(fittingSense(lo, translation, OBJECT_PRONOUN)).toBe(1);
    expect(fittingSense(lo, translation, 'pronoun')).toBe(0);
  });
});

it.each(['Ofrece [vino] a los invitados.', '[Vino] tinto de la casa.'])('leaves Spanish wine to its usual definition: "%s"', (sentence) => {
  expect(read('es', sentence)).toBeUndefined();
});
