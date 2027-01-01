import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

/** How a sentence begins that leaves out its "ich" or "wir": with a verb whose form says "I" or "we" and is seldom a command. */
const ICH_LEFT_OUT = {
  verbs: wordSet('habe hab hatte hätte werde werd würde freue freu freute fühle fühl fühlte frage schließe ärgere traue wundere überlege bedanke schäme interessiere beeile melde befinde wende getraue entschied kann konnte könnte'),
  after: wordSet('und aber'),
};
const WIR_LEFT_OUT = {
  verbs: wordSet('haben hatten hätten werden würden freuen freuten fühlen fühlten können konnten könnten'),
  after: wordSet('und aber'),
};

export const GERMAN = describeReading({
  code: 'de',
  phrases: {
    pronounForSeveral: {
      pronouns: new Set(['sie']),
      subjects: new Set(['ich', 'du', 'er', 'es', 'wir', 'ihr', 'man']),
      verbLast: new Set(['dass', 'daß', 'weil', 'wenn', 'ob', 'als', 'obwohl', 'bevor', 'nachdem', 'damit', 'während', 'bis', 'seit', 'seitdem', 'falls', 'sobald', 'solange', 'da', 'wie', 'wo', 'der', 'die', 'das', 'den', 'dem', 'denen', 'dessen', 'deren', 'was', 'welche', 'welcher', 'welches', 'welchen', 'welchem']),
      pluralBe: new Set(['sind', 'seien']),
      politeCapital: true,
    },
    verbs: {
      verbSecond: true,
      infinitiveMarker: 'zu',
      infinitive: /(?:en|ern|eln)$|^(?:sein|tun)$/u,
      subjects: ['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr'],
      auxiliaries: ['haben', 'sein', 'werden'],
      reflexive: {
        // The dative ones too ("ich habe mir das gedacht"): the phrase copy had only the accusative.
        pronouns: { sich: third(), mich: person('1s', 'ich', { subjectLeftOut: ICH_LEFT_OUT }), mir: person('1s', 'ich', { subjectLeftOut: ICH_LEFT_OUT }), dich: person('2s', 'du'), dir: person('2s', 'du'), uns: person('1p', 'wir', { subjectLeftOut: WIR_LEFT_OUT }), euch: person('2p', 'ihr') },
        dictionary: 'sich',
        name: (verb) => `sich ${verb}`,
        verbOf: () => null,
        apart: true,
        helping: ['haben'],
        between: [],
      },
      not: ['nicht'],
      verbLast: true,
    },
    expressionMatching: { anyFormOfFirstWord: true, onlyVerbsInAnyForm: true, reflexiveInAnyPerson: true },
    grammarWords: wordSet(`
      der die das den dem des ein eine einen einem einer eines
      und oder aber denn sondern dass ob wenn als wie weil da damit
      an auf aus bei bis durch für gegen hinter in im ins mit nach ohne seit über um unter von vom vor zu zum zur zwischen
      ich du er sie es wir ihr mich dich sich uns euch mir dir ihm ihn ihnen
      mein meine dein deine sein seine ihre unser unsere euer eure
      nicht auch noch schon sehr nur so dann hier dort
      ist bin bist sind seid war waren hat habe hast haben hatte hatten wird werden wurde wurden kann können muss müssen soll will
    `),
    commonestWords: wordSet(`
      sein haben werden sagen gehen kommen sehen machen geben wissen können
      Ding Mal Zeit Tag Jahr Mann Frau Leben Welt gut groß klein neu erst ander viel
    `),
    notThisPhrase: {
      passive: {
        by: 'von',
        helpers: wordSet('ist sind bin bist seid war waren wird werden wurde wurden worden sein gewesen'),
        participle: /^(ge|be|er|ver|zer|ent|emp|miss).*(t|en)$/u,
      },
      notWithCapital: { 'ein paar': 'Paar' },
      // "ob im guten oder schlechten Sinne": in a good or a bad sense; "auf Seiten mit Werbung": on pages with adverts.
      onlyAtEnd: new Set(['im guten']),
      // "das gehört zu haben": to have heard that.
      notBefore: { 'gehören zu': wordSet('haben'), 'auf seiten': wordSet('mit im in und zu') },
      politeYou: 'sie',
      particleEndsClause: wordSet('zu'),
      // "Hab mir anschließend eine Hülle gekauft": afterwards, not sich anschließen.
      mostlyLiteral: /^\S+ anschließend$/u,
    },
  },
  wordPage: {
    articles: { one: byGender({ m: 'der', f: 'die', n: 'das' }), several: byGender({ m: 'die', f: 'die', n: 'die' }) },
    prefixesAndEndings: { 'un-': 'not', 'zurück-': 'back', 'wieder-': 'again', 'vor-': 'before', 'nach-': 'after', 'aus-': 'out', 'mit-': 'with', 'über-': 'over', 'unter-': 'under', '-los': 'without', '-bar': '-able', '-heit': '-ness', '-keit': '-ness', '-chen': 'small', '-lein': 'small', '-in': 'woman', '-schaft': '-ship' },
    besideTheWord: 'plural',
    comparison: {
      comparative: [{ takenOff: 0, endings: wordSet('e en em er es') }],
      // The table has "größten", of "am größten".
      superlative: [{ takenOff: 2, endings: wordSet('e em er es') }],
      little: wordSet('wenig'),
      sameBeforeNoun: true,
    },
  },
});
