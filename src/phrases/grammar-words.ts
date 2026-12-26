/**
 * Grammar words and the commonest words, for recognising a saved expression
 * in another shape (partial matches and variants, chunks.ts). A grammar word
 * may stand between the words of an expression and never counts as one of
 * its words; an expression found only through the commonest words is not
 * offered.
 *
 * Where the language's analyser marks grammar words (Japanese particles and
 * auxiliaries: a span's data-grammar, see highlighter.ts) that mark is used
 * as well. For the other languages there is no such data in the app (the
 * tables of forms give no word frequencies), so the grammar words are short
 * hand-written lists of articles, pronouns, prepositions, conjunctions,
 * auxiliaries and the most frequent adverbs; any word of one letter counts
 * as one too. A language without a list takes every word of one or two
 * letters as a grammar word, Chinese, Japanese and Korean excepted (their
 * words are often one or two characters long): those take only their counted
 * list (12 Dec 2026, from Universal Dependencies treebanks).
 *
 * Since 11 Dec 2026 every language also has lists counted in real text
 * (src/text/grammar-lists.ts: its closed-class words, commonest adverbs and
 * commonest dictionary forms), so that what the hand-written lists did for a
 * few languages holds in all. The hand-written lists stay as additions: they
 * hold words the counted text lacks (Nynorsk forms, literary words).
 */
import { grammarLists } from '../text/grammar-lists';
import { primaryLanguage } from '../text/word-key';

const words = (text: string): ReadonlySet<string> => new Set(text.trim().toLowerCase().split(/\s+/));

const GRAMMAR: Record<string, ReadonlySet<string>> = {
  es: words(`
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
  nb: words(`
    og i på til av for med som at det en et ei den de dem der her da nå om fra men så eller når enn hvis fordi
    ved under over etter før mot uten hos mellom inn ut opp ned bort hjem
    jeg du han hun vi dere meg deg seg oss ham henne
    min mitt mine din ditt dine sin sitt sine hans hennes vår vårt våre deres dens dets
    ikke også bare jo vel nok visst noe noen ingen alle hver hvert
    er var vært har hadde blir ble blitt kan kunne skal skulle vil ville må måtte bør burde
    hva hvem hvor hvordan hvorfor hvilken hvilket hvilke
    eg ein eit dei dykk ho me frå då ikkje òg berre noko nokon nokre kva kven kvar korleis kvifor vere vore
  `),
  sv: words(`
    och i på till av för med som att det en ett den de dem där här då nu om från men så eller när än eftersom
    jag du han hon vi ni mig dig honom henne oss er sig man
    min mitt mina din ditt dina sin sitt sina hans hennes vår vårt våra ert era deras dess
    är var varit har hade haft blir blev blivit kan kunde ska skulle vill ville måste får fick inte vid hos under över efter före utan mot
  `),
  da: words(`
    og i på til af for med som at det en et den de dem der her da nu om fra men så eller når end hvis fordi
    jeg du han hun vi mig dig ham hende os jer sig man
    min mit mine din dit dine sin sit sine hans hendes vores jeres deres dets dens
    er var været har havde haft bliver blev blevet kan kunne skal skulle vil ville må måtte ikke ved hos under over efter før uden mod
  `),
  nl: words(`
    de het een en of maar want dus dat die dit deze wat wie waar als dan in op aan van voor met door bij naar uit tot om over onder tegen zonder
    ik jij je hij zij ze wij we jullie u mij me hem haar ons hen hun zich men
    mijn jouw uw zijn onze ons
    is was ben bent waren heb hebt heeft had hadden word wordt werd kan kun kunt kunnen kon zal zou wil wilt moet mag niet er
  `),
  pl: words(`
    i a w we z ze na do że się nie to jak co ale o po za od przez dla przy bez pod nad przed między u ku czy lub albo
    ja ty on ona ono my wy oni one mnie mi cię ci go jego jej mu nam nas was wam im ich sobie siebie
    mój moja moje moi mojego mojej twój twoja twoje swój swoja swoje nasz nasza nasze wasz wasza wasze
    jest są był była było byli były będzie będą być ten ta te tego tej kto komu kogo co czego tak już też tylko
  `),
  ar: words(`
    في من إلى الى على عن مع عند لدى منذ حتى بين نحو دون
    و ف ب ل ك أن ان إن أو او ثم بل لكن لأن إذا اذا لو كي
    لا ما لم لن قد سوف
    هو هي هم هن هما أنا انا أنت انت نحن أنتم
    هذا هذه ذلك تلك هؤلاء أولئك الذي التي الذين اللذان اللتان
    كل بعض غير
    كان كانت كانوا يكون تكون
  `),
  en: words(`
    a an the and or but nor so if as at by for from in into of off on onto out over to up with without about
    i you he she it we they me him her us them my your his its our their this that these those
    is am are was were be been being have has had do does did will would shall should can could may might must
    not no also very just than then there here what which who whom whose when where why how
  `),
  fr: words(`
    à au aux de du des en dans par pour sur sous sans avec chez vers entre contre depuis pendant avant après
    le la les un une l d j m n s t c qu
    et ou mais donc or ni car que qui quoi dont où si comme quand lorsque puisque
    je tu il elle on nous vous ils elles me te se lui leur leurs eux moi toi soi y
    mon ma mes ton ta tes son sa ses notre nos votre vos
    ce cet cette ces ceci cela ça
    ne pas plus très aussi déjà encore bien
    ai as a avons avez ont avait avaient est suis es sommes êtes sont était étaient
  `),
  de: words(`
    der die das den dem des ein eine einen einem einer eines
    und oder aber denn sondern dass ob wenn als wie weil da damit
    an auf aus bei bis durch für gegen hinter in im ins mit nach ohne seit über um unter von vom vor zu zum zur zwischen
    ich du er sie es wir ihr mich dich sich uns euch mir dir ihm ihn ihnen
    mein meine dein deine sein seine ihre unser unsere euer eure
    nicht auch noch schon sehr nur so dann hier dort
    ist bin bist sind seid war waren hat habe hast haben hatte hatten wird werden wurde wurden kann können muss müssen soll will
  `),
  it: words(`
    a al alla allo ai agli alle di del della dello dei degli delle da dal dalla in nel nella con su sul sulla per tra fra
    il lo la i gli le un uno una
    e ed o ma che se come quando perché anche
    io tu lui lei noi voi loro mi ti si ci vi ne
    mio mia miei mie tuo tua suo sua nostro nostra vostro vostra
    questo questa questi queste quello quella quelli quelle
    non più molto già ancora
    ho hai ha abbiamo avete hanno è sono era erano
  `),
  pt: words(`
    a ao aos à às de do da dos das em no na nos nas num numa por pelo pela pelos pelas para com sem sobre entre até
    o os as um uma uns umas
    e ou mas nem que se como quando porque embora
    eu tu ele ela nós vós eles elas me te lhe lhes
    meu minha meus minhas teu tua seu sua seus suas nosso nossa
    este esta isto estes estas esse essa isso aquele aquela aquilo
    não já muito mais menos também ainda
    há tem têm tinha foi era é são
  `),
};
// A Norwegian book written in Nynorsk is read as Norwegian (nb): the list above has Nynorsk's grammar words too.
GRAMMAR.nn = GRAMMAR.nb!;
GRAMMAR.no = GRAMMAR.nb!;

/** The commonest content words (dictionary forms): a match made only of these is not offered. */
const COMMON: Record<string, ReadonlySet<string>> = {
  es: words(`
    ser estar tener hacer ir poder decir ver dar saber querer llegar pasar deber poner parecer quedar creer hablar
    llevar dejar seguir encontrar llamar venir pensar salir volver tomar conocer vivir sentir mirar
    es era fue son está estaba
    cosa vez tiempo día año hombre mujer vida mundo parte bien así ahora todo toda todos todas otro otra otros otras
    mismo misma bueno buena grande gran nuevo nueva primero primera mucho mucha muchos muchas poco poca
  `),
  nb: words(`
    være ha gjøre gå komme si se få ta gi stå ligge sitte vite tro tenke
    ting gang tid dag år mann kvinne liv verden del godt bra stor liten ny første mye mange lite annen andre samme
  `),
  ar: words(`
    قال يقول كان يكون جاء ذهب رأى أخذ جعل
    شيء يوم سنة رجل امرأة حياة عالم كبير صغير جديد أول كثير
  `),
  en: words(`
    say go get make know think take see come want look use find give tell work call
    thing time day year man woman life world way good new first last long great little own other old big
  `),
  fr: words(`
    être avoir faire dire aller voir savoir pouvoir vouloir venir prendre donner
    chose fois temps jour an année homme femme vie monde bon grand petit nouveau premier autre même tout
  `),
  de: words(`
    sein haben werden sagen gehen kommen sehen machen geben wissen können
    Ding Mal Zeit Tag Jahr Mann Frau Leben Welt gut groß klein neu erst ander viel
  `),
};
COMMON.nn = COMMON.nb!;
COMMON.no = COMMON.nb!;


/** Languages whose words are often one or two characters long. */
const SHORT_WORDS = new Set(['zh', 'ja', 'ko']);

/** Whether a word, or the dictionary form it follows, is a grammar word of the language. */
export function grammarWords(language: string): (word: string, form?: string) => boolean {
  const code = primaryLanguage(language);
  const counted = grammarLists(code);
  // No length rule: a one-character word is as often a content word (人, 水) as a grammar word (的, 了).
  if (SHORT_WORDS.has(code)) return (word, form) => counted.has('grammar', word) || (form !== undefined && counted.has('grammar', form));
  const typed = GRAMMAR[code];
  const listed = (word: string) => typed?.has(word) === true || counted.has('grammar', word);
  if (!typed && !counted.any('grammar')) return (word) => [...word].length <= 2;
  return (word, form) => [...word].length === 1 || listed(word.toLowerCase()) || (form !== undefined && listed(form.toLowerCase()));
}

/**
 * The same, but only of words that a list names: where the language has no list, a word of two letters is most often
 * an ordinary one. Vietnamese cá "fish" was "euphemistic form of k (thousand)" and vị "taste" was "for the sake of",
 * because their grammar sense was taken over their first (found on 25 Dec 2026).
 */
export function listedGrammarWords(language: string): (word: string) => boolean {
  const code = primaryLanguage(language);
  return GRAMMAR[code] || grammarLists(code).any('grammar') ? grammarWords(language) : () => false;
}

/** Whether a dictionary form is among the language's commonest words (or a grammar word). */
export function commonWords(language: string): (form: string) => boolean {
  const code = primaryLanguage(language);
  const list = COMMON[code];
  const counted = grammarLists(code);
  const grammar = grammarWords(language);
  return (form) => grammar(form) || (list?.has(form) ?? false) || (list?.has(form.toLowerCase()) ?? false) || counted.has('common', form.toLowerCase());
}
