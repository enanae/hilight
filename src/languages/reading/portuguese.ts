import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import { NEVER } from '../never';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

export const PORTUGUESE = describeReading({
  code: 'pt',
  phrases: {
    verbs: {
      // compor, propor and pôr are verbs too: one copy left out -or, another -ir; none ends in -ur.
      infinitive: /(?:ar|er|ir|or|ôr)$/u,
      subjects: ['eu', 'tu', 'você', 'ele', 'ela', 'nós', 'vós', 'vocês', 'eles', 'elas'],
      auxiliaries: ['ter', 'haver'],
      reflexive: {
        // "vos" is rare today, but books have it: one copy had it, the matcher's did not.
        pronouns: { se: third(), me: person('1s', 'eu'), te: person('2s', 'tu'), nos: person('1p', 'nós'), vos: person('2p', 'vós') },
        dictionary: 'se',
        name: (verb) => `${verb}-se`,
        verbOf: (word) => /^(.+(?:ar|er|ir|or|ôr))-se$/u.exec(word)?.[1] ?? null,
        helping: ['ter', 'haver'],
        between: ['o', 'a', 'os', 'as', 'lhe', 'lhes'],
        // "me lembro", "me lembrei", "me lembrava"; "me deram" (they gave me) is not dar-se.
        personEndings: { me: /(?:o|ei|i|va|ia)$/u, nos: /mos$/u },
      },
    },
    expressionMatching: { anyFormOfFirstWord: true, twoWordsAsPrinted: true, onlyVerbsInAnyForm: true, reflexiveVerbs: true },
    // Only after "to have": after "to be" the participle is an adjective too often ("está cansado").
    participleAfterHelpingVerb: {
      have: wordSet(`tenho tens tem temos têm tinha tinhas tínhamos tinham teve tiveram terei terá teremos terão tenha tenhamos tenham
        tivesse tivessem tiver tiverem teria teriam ter tendo havia haviam`),
      reflexiveBe: NEVER,
      be: NEVER,
      afterBe: NEVER,
      participle: /(?:[aií]d|(?:fe|escr|d)it|vist|post|abert|cobert)o$/u,
      nouns: wordSet('cuidado sentido resultado estado lado pedido significado passado marido partido conteúdo mercado gado soldado advogado'),
      state: {
        be: /^(?:sou|és|é|somos|são|eras?|éramos|eram)$/u,
        followedBy: new Set(['e', 'mas', 'ou', 'hoje', 'agora', 'porque']),
        always: /^(?:estou|estás?|estamos|estão|estav(?:a|am|as)|estávamos|estev(?:e|am)|estiveram|estar|esteja|estejam)$/u,
        adverbs: new Set(['acima', 'abaixo', 'perto', 'longe', 'fora', 'dentro', 'demasiado', 'meio']),
        butVerb: /^considerad[oa]s?$/u,
      },
    },
    grammarWords: wordSet(`
      a ao aos à às de do da dos das em no na nos nas num numa por pelo pela pelos pelas para com sem sobre entre até
      o os as um uma uns umas
      e ou mas nem que se como quando porque embora
      eu tu ele ela nós vós eles elas me te lhe lhes
      meu minha meus minhas teu tua seu sua seus suas nosso nossa
      este esta isto estes estas esse essa isso aquele aquela aquilo
      não já muito mais menos também ainda
      há tem têm tinha foi era é são
    `),
    notThisPhrase: {
      onlyAtStart: new Set(['e se']),
      onlyBeforeVerb: { 'como se': /ss(e|es|em|emos|eis)$/u },
      notBefore: {
        // "na época passada" is last season, "na época de 1990" in the period of.
        'na época': wordSet('passada anterior seguinte atual actual de do da dos das em'),
        // "de cabeça baixa": with your head bowed, not from memory.
        'de cabeça': wordSet('baixa erguida alta quente fria cheia'),
        // "rematou de pé esquerdo": shot with the left foot.
        'de pé': wordSet('esquerdo direito'),
      },
      notAfter: {
        // "dor de cabeça": a headache.
        'de cabeça': wordSet('dor dores'),
        // "acho bem que": I think it right that, "ainda bem que" it is good that; "de princípio a fim": from start to finish.
        'bem que': wordSet('ainda acho achas acha achamos acham'),
        'a fim': wordSet('princípio início'),
        // "foi assim que": that was how.
        'assim que': wordSet('é foi era será seria fora fosse for sido ser'),
        // "afirma agora que": now says that.
        'agora que': wordSet('diz dizem disse disseram afirma afirmam afirmou informa sei sabe sabemos sabem'),
        // "se tinha sentido inspirado": had felt inspired.
        'ter sentido': wordSet('me te se nos'),
      },
      onlyWithEarlier: {
        'do que': wordSet('mais menos melhor pior maior menor melhores piores maiores menores antes outro outra outros outras superior inferior superiores inferiores diferente diferentes'),
      },
    },
  },
  wordPage: {
    articles: { one: byGender({ m: 'o', f: 'a' }), several: byGender({ m: 'os', f: 'as' }) },
    prefixesAndEndings: { 're-': 'again', 'des-': 'reverse', 'mal-': 'badly', 'pre-': 'before', '-inho': 'small', '-inha': 'small', '-mente': '-ly' },
  },
  practice: {
    infinitiveAsNoun: 'yes',
  },
});
