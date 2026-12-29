import { byGender } from '../by-gender';
import { person, third } from '../reflexive-pronouns';
import { wordSet } from '../word-set';
import { describeReading } from './describe';

/** How a sentence begins that leaves out its "ik" or "we". The verbs are seldom said there about somebody else. */
const SUBJECT_LEFT_OUT = {
  verbs: wordSet('voel voelde voelden verheug verheugde verheugen verbaas schaam schaamde erger ergerde heb hebben had hadden vraag kan kon kunnen'),
  after: wordSet('en maar'),
};

export const DUTCH = describeReading({
  code: 'nl',
  phrases: {
    pronounForSeveral: {
      pronouns: new Set(['ze', 'zij']),
      subjects: new Set(['ik', 'jij', 'je', 'hij', 'het', 'we', 'wij', 'jullie', 'u', 'men']),
      verbLast: new Set(['dat', 'omdat', 'als', 'of', 'toen', 'wanneer', 'terwijl', 'hoewel', 'voordat', 'nadat', 'zodat', 'totdat', 'sinds', 'zodra', 'die', 'wat', 'waar']),
      pluralBe: new Set(['zijn']),
      politeCapital: false,
    },
    verbs: {
      verbSecond: true,
      infinitiveMarker: 'te',
      infinitive: /en$|^(?:zijn|doen|gaan|slaan|staan|zien)$/u,
      subjects: ['ik', 'jij', 'je', 'hij', 'zij', 'ze', 'het', 'wij', 'we', 'jullie', 'u'],
      auxiliaries: ['hebben', 'zijn', 'worden'],
      reflexive: {
        // The counted list had "ons=ik": "ons" is the reflexive of wij/we.
        pronouns: { zich: third(), me: person('1s', 'ik', { subjectLeftOut: SUBJECT_LEFT_OUT }), mij: person('1s', 'ik', { subjectLeftOut: SUBJECT_LEFT_OUT }), je: person('2s', 'je'), ons: person('1p', 'we', { subjectLeftOut: SUBJECT_LEFT_OUT }) },
        dictionary: 'zich',
        name: (verb) => `zich ${verb}`,
        verbOf: () => null,
        apart: true,
        helping: ['hebben'],
        between: [],
      },
      not: ['niet'],
      verbLast: true,
    },
    expressionMatching: { anyFormOfFirstWord: true, reflexiveInAnyPerson: true },
    grammarWords: wordSet(`
      de het een en of maar want dus dat die dit deze wat wie waar als dan in op aan van voor met door bij naar uit tot om over onder tegen zonder
      ik jij je hij zij ze wij we jullie u mij me hem haar ons hen hun zich men
      mijn jouw uw zijn onze ons
      is was ben bent waren heb hebt heeft had hadden word wordt werd kan kun kunt kunnen kon zal zou wil wilt moet mag niet er
    `),
    notThisPhrase: {
      mostlyLiteral: /^(?:het|'t)\s\p{L}+n$/iu,
      // "wat ben je aan het doen?": what are you doing?
      notAfter: { 'het doen': new Set(['aan']) },
      notBefore: {
        // "hou je van sport?": do you like sport? Its je is you, not yourself.
        'zich houden': wordSet('van ervan er niet iets een het de hand handen mond nog meer echt werkelijk'),
        'het bekijken': new Set(['van']),
        // "in het vervolg op", "in het vervolg hiervan": in what follows it.
        'in het vervolg': new Set(['op', 'van', 'hiervan', 'daarvan']),
      },
    },
  },
  wordPage: {
    articles: { one: byGender({ n: 'het', m: 'de', f: 'de', c: 'de' }), several: byGender({ m: 'de', f: 'de', n: 'de', c: 'de' }) },
    prefixesAndEndings: { 'on-': 'not', 'her-': 'again', '-loos': 'without', '-heid': '-ness', '-tje': 'small', '-je': 'small' },
    comparison: {
      comparative: [{ takenOff: 0, endings: wordSet('e s') }],
      superlative: [{ takenOff: 0, endings: wordSet('e en') }],
      little: wordSet('weinig'),
    },
  },
});
