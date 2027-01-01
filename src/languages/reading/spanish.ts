import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import type { ArticleFor } from '../shape';
import { NEVER } from '../never';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

/** The parts a Spanish word is spoken in, by its vowels: a-gua, au-la, a-or-ta. */
const SPANISH_VOWELS = /[iuü]?[aeo][iuy]?|[iuü]+/g;

/** Feminine nouns with "la" before a stressed "a": two letters' names, women (la árbitra), and an English word said "eil". */
const LA_BEFORE_STRESSED_A = new Set(['hache', 'alfa', 'árbitra', 'angla', 'ale']);

/**
 * Whether a Spanish feminine noun takes "el" in the singular, because it begins with a stressed "a", also after a
 * silent h: "el agua, las aguas". Without an accent, a word that ends in a vowel, n or s is stressed on the part
 * before its last. Of a noun of several words the first counts (el arma blanca), unless it is an adjective (la alta mar).
 */
function takesElThoughFeminine(noun: string): boolean {
  const [first = '', ...rest] = noun.toLowerCase().split(' ');
  if (LA_BEFORE_STRESSED_A.has(first) || (first === 'alta' && rest.length > 0) || noun === 'alma mater') return false;
  if (/^h?á/.test(first)) return true;
  return /^h?a.*[aeouins]$/.test(first) && !/[áéíóú]/.test(first) && first.match(SPANISH_VOWELS)?.length === 2;
}

const spanishArticle: ArticleFor = (gender, noun) => byGender({ m: 'el', f: takesElThoughFeminine(noun) ? 'el' : 'la' })(gender, noun);

export const SPANISH = describeReading({
  code: 'es',
  phrases: {
    verbs: {
      // reír, oír end in -ír.
      infinitive: /(?:ar|er|ir|ír)$/u,
      subjects: ['yo', 'tú', 'él', 'ella', 'usted', 'nosotros', 'nosotras', 'vosotros', 'vosotras', 'ellos', 'ellas', 'ustedes'],
      auxiliaries: ['haber'],
      reflexive: {
        // The counted list also had "usted=tú" and "nosotros": a subject, never a reflexive pronoun.
        pronouns: { se: third(), me: person('1s', 'yo'), te: person('2s', 'tú'), nos: person('1p', 'nosotros'), os: person('2p', 'vosotros') },
        dictionary: 'se',
        name: (verb) => `${verb}se`,
        verbOf: (word) => /^(.+(?:ar|er|ir|ír))se$/u.exec(word)?.[1] ?? null,
        helping: ['haber'],
        between: ['lo', 'la', 'los', 'las', 'le', 'les'],
      },
    },
    expressionMatching: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true },
    // Only after "to have": after "to be" the participle is an adjective too often ("está cansado").
    participleAfterHelpingVerb: {
      have: wordSet(`he has ha hemos habéis han había habías habíamos habíais habían hubo hubieron habré habrás habrá habremos habrán
        haya hayas hayamos hayan hubiera hubieras hubiéramos hubieran hubiese hubiesen habría habrías habríamos habrían haber habiendo`),
      reflexiveBe: NEVER,
      be: NEVER,
      afterBe: NEVER,
      participle: /(?:[aií]d|ch|rt|st|lt|[ie]t)o$/u,
      nouns: new Set(),
      state: {
        be: /^(?:soy|eres|es|somos|sois|son|eras?|éramos|eran)$/u,
        followedBy: new Set(['y', 'e', 'o', 'pero', 'hoy', 'porque']),
        always: /^(?:estoy|estás?|estamos|están|estab(?:a|as|an)|estábamos|estuv(?:o|e|ieron|imos)|estar|est(?:é|én))$/u,
        adverbs: new Set(['arriba', 'abajo', 'cerca', 'lejos', 'fuera', 'dentro', 'demasiado', 'medio']),
        // Regarded, not "considerate".
        butVerb: /^considerad[oa]s?$/u,
      },
    },
    grammarWords: wordSet(`
      a al ante bajo con contra de del desde durante en entre hacia hasta mediante para por según sin so sobre tras
      el la lo los las un una unos unas
      y e o u ni que pero sino si como cuando donde mientras porque aunque pues luego
      yo tú tu él ella ello ellos ellas nosotros nosotras vosotros vosotras usted ustedes
      me te se nos os le les mí ti sí conmigo contigo consigo
      mi mis tus su sus nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras
      este esta esto estos estas ese esa eso esos esas aquel aquella aquello aquellos aquellas
      qué quién quiénes cuál cuáles cuánto dónde cómo cuándo cual cuales quien quienes cuyo cuya
      no ya muy más menos tan también tampoco aún todavía casi solo sólo
      algo alguien nada nadie algún alguno alguna algunos algunas ningún ninguno ninguna
      he has ha hemos habéis han había habías habíamos habían haya hay habría hubo
    `),
    commonestWords: wordSet(`
      ser estar tener hacer ir poder decir ver dar saber querer llegar pasar deber poner parecer quedar creer hablar
      llevar dejar seguir encontrar llamar venir pensar salir volver tomar conocer vivir sentir mirar
      es era fue son está estaba
      cosa vez tiempo día año hombre mujer vida mundo parte bien así ahora todo toda todos todas otro otra otros otras
      mismo misma bueno buena grande gran nuevo nueva primero primera mucho mucha muchos muchas poco poca
    `),
    notThisPhrase: {
      // "hasta la próxima semana", "no es nada fácil", "como nuevo secretario", "y qué funciones", "en Punta del Este".
      onlyAtEnd: new Set(['de malas', 'hasta la próxima', 'no es nada', 'como nuevo', 'y qué', 'en punta', 'al punto']),
      notAfter: {
        'a la renta': new Set(['impuesto', 'impuestos']),
        // "la mesita de noche" is the bedside table.
        'de noche': new Set(['mesa', 'mesas', 'mesita', 'mesitas', 'mesilla', 'mesillas']),
      },
      notBefore: {
        'antes del día': new Set(['de', 'del']),
        'al fin': new Set(['de', 'del']),
        'de cerca': new Set(['de']),
        // "al punto de congelación": to freezing point; "al momento de pagar": when paying; "de golpe de Estado": of a coup.
        'al punto': new Set(['de', 'del']),
        'al momento': new Set(['de', 'del']),
        'de golpe': new Set(['de']),
        'en su punto': new Set(['más', 'de']),
        // "mano de obra" is workers, "tierra batida" clay, "el terreno de juego" the pitch.
        'de la mano de': new Set(['obra']),
        'de la mano': new Set(['de']),
        'en tierra': new Set(['batida']),
        'sobre el terreno': new Set(['de']),
        'de pena': new Set(['de']),
        'de seguro': new Set(['de']),
        'en parte': new Set(['de', 'del']),
      },
    },
  },
  wordPage: {
    articles: { one: spanishArticle, several: byGender({ m: 'los', f: 'las' }), masculineBeforeFeminine: takesElThoughFeminine },
    prefixesAndEndings: { 're-': 'again', 'des-': 'reverse', 'mal-': 'badly', 'sub-': 'under', 'pre-': 'before', 'contra-': 'against', '-ito': 'small', '-ita': 'small', '-illo': 'small', '-uelo': 'small', '-mente': '-ly' },
  },
  practice: {
    infinitiveAsNoun: 'yes',
  },
});
