import { wordSet } from '../word-set';
import { describeReading } from './describe';

export const FINNISH = describeReading({
  code: 'fi',
  phrases: {
    expressionMatching: { anyFormOfFirstWord: true },
    verbs: 'not checked',
    grammarWords: 'not checked',
    // "siirtyä asiasta toiseen": to go from one thing to another.
    notThisPhrase: { onlyAtStart: new Set(['asiasta toiseen']) },
  },
  wordPage: {
    prefixesAndEndings: { '-ton': 'without', '-tön': 'without' },
    comparison: {
      little: wordSet('vähän'),
      // nopeasti: nopeammin, nopeimmin.
      bySpelling: { adverbs: /sti$/u, comparative: /(?:[aeouyäö]|ii)mmin$/u, superlative: /(?:[^i]immin|iten)$/u },
      // vanha-: vanhempi, vanhemman; vanhin, vanhimman. kaunii-: kauniimpi, kaunein.
      ofStem: (stem, printed) => {
        const [, start = '', vowels = ''] = /^(.*?)([aeiouyäö]{1,2})$/u.exec(stem) ?? [];
        if (start.length < 2 || !printed.startsWith(start)) return null;
        const rest = printed.slice(start.length);
        const beforeMore = [vowels, vowels.replace(/[aä]$/u, 'e')];
        if (beforeMore.some((end) => rest.startsWith(end) && /^m(?:p[iaä]|m[aäi])/u.test(rest.slice(end.length)))) return 'comparative';
        // The last a, ä, e or i gives way to the i (vanhin, suurin); an o, u, y or ö stays (helpoin).
        const beforeMost = [`${/[ouyö]$/u.test(vowels) ? vowels : vowels.slice(0, -1)}i`, 'ei'];
        return beforeMost.some((end) => rest.startsWith(end) && /^(?:n$|nt[aä]|mp[iaä]|mm[aäi])/u.test(rest.slice(end.length))) ? 'superlative' : null;
      },
    },
  },
  practice: {
    nounsHaveGender: 'no',
  },
});
