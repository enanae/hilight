// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import type { DictionaryEntry, LookupResult } from '../src/types';

const lookupExact = vi.fn<(language: string, forms: readonly string[]) => Promise<LookupResult>>();
vi.mock('../src/dictionary/lookup', () => ({ lookupExact: (language: string, forms: readonly string[]) => lookupExact(language, forms) }));

const { clauseParticle, joinedVerbForms, setParticleVerbs, particleVerbKey } = await import('../src/text/particle-verbs');
const { normalizeWord, tokenize } = await import('../src/text/tokenizer');
const { forgetParticleVerbs, learnParticleVerb, verbForms } = await import('../src/app/particle-verbs');
const { setFormTable } = await import('../src/forms/registry');
const { loadGrammarLists } = await import('../src/text/grammar-lists');
type FormTable = import('../src/forms/table').FormTable;

/** A table of word forms with these dictionary forms and their forms, as the German one lists them. */
function tableOf(lemmas: Record<string, string[]>): FormTable {
  const byForm = new Map<string, string[]>();
  for (const [lemma, forms] of Object.entries(lemmas)) {
    byForm.set(lemma.toLowerCase(), byForm.get(lemma.toLowerCase()) ?? []);
    // A dictionary form that is also another's form lists itself first, as the table does for a word mostly its own ("weit").
    for (const form of forms) byForm.set(form, [...(byForm.get(form) ?? []), ...(byForm.get(form)?.length === 0 ? [form] : []), lemma]);
  }
  return {
    candidates: (key) => byForm.get(key) ?? null,
    family: (lemma) => lemmas[lemma]?.length ?? 0,
    formsOf: (lemma) => lemmas[lemma] ?? [],
    size: { pairs: 0, lemmas: Object.keys(lemmas).length },
  };
}

/** The particle (and reflexive) found for `word` in `sentence`, as text; null when none. */
function particleOf(language: string, sentence: string, word: string): string | null {
  const tokens = tokenize(sentence, language);
  const index = tokens.findIndex((token) => token.isWord && token.text === word);
  const found = clauseParticle(tokens, index, language, (text) => normalizeWord(text, language));
  return found ? [found.particle, found.reflexive].filter(Boolean).join(' ') : null;
}

/** Each word of the sentence with its key, "printed:key" where they differ. */
function keys(language: string, sentence: string): string[] {
  return tokenize(sentence, language)
    .filter((token) => token.isWord)
    .map((token) => (token.lemma ? `${token.text}:${token.lemma}` : token.text));
}

const verbEntry = (word: string, lemma: string): DictionaryEntry => ({
  word,
  phonetic: '',
  definitions: [{ partOfSpeech: 'Verb', text: `third-person singular present of ${lemma}`, formOf: true, lemma }],
});

beforeAll(() => Promise.all(['de', 'nl', 'sv', 'nb', 'da'].map(loadGrammarLists)));

afterEach(() => {
  forgetParticleVerbs();
  for (const language of ['de', 'nl', 'sv', 'nb', 'da']) setParticleVerbs(language, new Map());
  setFormTable('de', null);
  lookupExact.mockReset();
});

describe('the particle in a verb’s clause (RC4)', () => {
  it('German: a particle alone at the end of the clause', () => {
    expect(particleOf('de', 'Sie fängt morgen an.', 'fängt')).toBe('an');
    expect(particleOf('de', 'Er kommt heute Abend mit.', 'kommt')).toBe('mit');
    expect(particleOf('de', 'Ich rufe dich morgen an, wenn ich Zeit habe.', 'rufe')).toBe('an');
    expect(particleOf('de', 'Wann kommst du zurück?', 'kommst')).toBe('zurück');
  });

  it('German: a preposition with its noun is not a particle', () => {
    expect(particleOf('de', 'Er wartet auf den Bus.', 'wartet')).toBeNull();
    expect(particleOf('de', 'Sie fängt mit der Arbeit an.', 'fängt')).toBe('an');
    expect(particleOf('de', 'Sie geht mit ihm nach Hause.', 'geht')).toBeNull();
    // The particle is in another clause.
    expect(particleOf('de', 'Er wartet, bis sie ankommt.', 'wartet')).toBeNull();
  });

  it('German: the particle itself and a verb after it have none', () => {
    expect(particleOf('de', 'Sie fängt morgen an.', 'an')).toBeNull();
  });

  it('Dutch: a particle at the end of the clause, not a stranded preposition', () => {
    expect(particleOf('nl', 'Hij belt me morgen op.', 'belt')).toBe('op');
    expect(particleOf('nl', 'Ze komt vanavond terug.', 'komt')).toBe('terug');
    expect(particleOf('nl', 'Hij wacht op de bus.', 'wacht')).toBeNull();
    expect(particleOf('nl', 'Waar wacht je op?', 'wacht')).toBeNull();
    expect(particleOf('nl', 'Ik denk er niet aan.', 'denk')).toBeNull();
  });

  it('Norwegian, Swedish, Danish: the particle right after the verb, with a reflexive pronoun', () => {
    expect(particleOf('nb', 'Han tok på seg jakka.', 'tok')).toBe('på seg');
    expect(particleOf('nb', 'Hun fant ut hva som skjedde.', 'fant')).toBe('ut');
    expect(particleOf('sv', 'Jag tycker om dig.', 'tycker')).toBe('om sig');
    expect(particleOf('da', 'Han gav op.', 'gav')).toBe('op');
    expect(particleOf('nb', 'Han tok bussen.', 'tok')).toBeNull();
  });

  it('Nordic: an object pronoun or "not" may stand between the verb and its particle (Ane, 17 Dec 2026)', () => {
    expect(particleOf('nb', 'Jeg slipper dem inn da.', 'slipper')).toBe('inn');
    expect(particleOf('nb', 'Hun slapp ikke inn.', 'slapp')).toBe('inn');
    expect(particleOf('nb', 'Han tok den ikke på.', 'tok')).toBe('på');
    expect(particleOf('da', 'Hun lukker dem ind.', 'lukker')).toBe('ind');
    expect(particleOf('sv', 'Hon släpper inte in dem.', 'släpper')).toBe('in');
    // A particle that is also a preposition, after a word in between, starts a phrase unless it ends the clause
    // (treebank check, 18 Dec 2026): "fikk ham til å", "dro han til Oslo", "sto han på ski".
    expect(particleOf('nb', 'Hun fikk ham til å le.', 'fikk')).toBeNull();
    expect(particleOf('nb', 'Så dro han til Oslo.', 'dro')).toBeNull();
    expect(particleOf('sv', 'Det är inte på grund av det.', 'är')).toBeNull();
    expect(particleOf('nb', 'Jeg skjønner ikke hvordan hun får det til, sier han.', 'får')).toBe('til');
    // A noun between them is no pronoun: "tok bussen ut" is not read as "ta ut".
    expect(particleOf('nb', 'Han tok bussen ut.', 'tok')).toBeNull();
    // Three words between are too many.
    expect(particleOf('nb', 'Han tok det ikke alltid opp.', 'tok')).toBeNull();
  });

  it('Nordic: the subject may stand there too, where the verb comes first', () => {
    expect(particleOf('sv', 'Till sist steg han upp och gick.', 'steg')).toBe('upp');
    expect(particleOf('nb', 'Derfor fant jeg ut at det var sant.', 'fant')).toBe('ut');
    expect(particleOf('da', 'Selv om vinteren stod han op klokken seks.', 'stod')).toBe('op');
    expect(particleOf('sv', 'Sedan gick han till skolan.', 'gick')).toBeNull();
  });

  it('Dutch: a clause ends before the word that starts the next, with no comma', () => {
    expect(particleOf('nl', 'Hij geeft aan dat het klopt.', 'geeft')).toBe('aan');
    expect(particleOf('nl', 'Zij gaf op omdat ze moe was.', 'gaf')).toBe('op');
  });

  it('German "aber" stands inside its clause', () => {
    expect(particleOf('de', 'Der Termin steht aber noch nicht fest.', 'steht')).toBe('fest');
  });

  it('joins the verb and its particle around the pronoun, leaving the pronoun its own word', () => {
    setParticleVerbs('nb', new Map([[particleVerbKey('slipper', { particle: 'inn' }), 'slippe inn']]));
    expect(keys('nb', 'Jeg slipper dem inn da.')).toEqual(['Jeg', 'slipper:slippe inn', 'dem', 'inn:slippe inn', 'da']);
  });
});

describe('the joined verb to ask for', () => {
  it('German and Dutch join particle and infinitive; Nordic writes words with spaces', () => {
    expect(joinedVerbForms('de', 'fangen', { particle: 'an' })).toEqual(['anfangen']);
    expect(joinedVerbForms('nl', 'bellen', { particle: 'op' })).toEqual(['opbellen']);
    expect(joinedVerbForms('nb', 'ta', { particle: 'på', reflexive: 'seg' })).toEqual(['ta på seg', 'ta på']);
  });

  it('sein and zijn are never joined ("Die Tür ist zu")', () => {
    expect(joinedVerbForms('de', 'sein', { particle: 'zu' })).toEqual([]);
    expect(joinedVerbForms('nl', 'zijn', { particle: 'op' })).toEqual([]);
  });

  it('the verbs an entry is a form of, not an adverb', () => {
    expect(verbForms(verbEntry('fängt', 'fangen'))).toEqual(['fangen']);
    expect(verbForms({ word: 'morgen', phonetic: '', definitions: [{ partOfSpeech: 'Adverb', text: 'tomorrow' }] })).toEqual([]);
  });
});

describe('a joined verb known to the tokenizer', () => {
  it('saves the verb and its particle under the joined verb, here only', () => {
    setParticleVerbs('de', new Map([[particleVerbKey('fängt', { particle: 'an' }), 'anfangen']]));
    expect(keys('de', 'Sie fängt morgen an. Er fängt den Ball.')).toEqual(['Sie', 'fängt:anfangen', 'morgen', 'an:anfangen', 'Er', 'fängt', 'den', 'Ball']);
    const verb = tokenize('Sie fängt morgen an.', 'de').find((token) => token.text === 'fängt');
    expect(verb?.joined).toBe('fängt … an');
  });

  it('keeps an object pronoun out of a Nordic verb without one', () => {
    setParticleVerbs('sv', new Map([[particleVerbKey('tycker', { particle: 'om', reflexive: 'sig' }), 'tycka om']]));
    expect(keys('sv', 'Jag tycker om dig.')).toEqual(['Jag', 'tycker:tycka om', 'om:tycka om', 'dig']);
    setParticleVerbs('nb', new Map([[particleVerbKey('tok', { particle: 'på', reflexive: 'seg' }), 'ta på seg']]));
    const tokens = tokenize('Han tok på seg jakka.', 'nb');
    expect(keys('nb', 'Han tok på seg jakka.')).toEqual(['Han', 'tok:ta på seg', 'på:ta på seg', 'seg:ta på seg', 'jakka']);
    expect(tokens.find((token) => token.text === 'tok')?.joined).toBe('tok på seg');
  });
});

describe('a joined verb the table of word forms knows', () => {
  const useTable = () =>
    setFormTable(
      'de',
      tableOf({
        fangen: ['fängt', 'fing'],
        anfangen: ['anfängt', 'angefangen'],
        nehmen: ['nahm'],
        annehmen: ['annahm'],
        malen: ['mal', 'malt'],
        anmalen: ['anmalt'],
        wegnehmen: ['wegnahm'],
        legen: ['legte'],
        weglegen: ['weglegte'],
        sehen: ['sah', 'sieht'],
        aussehen: ['aussah'],
        kommen: ['kommt', 'gekommen'],
        ankommen: ['ankommt'],
        gehen: ['geht'],
        abgehen: ['abgeht'],
        strahlen: ['strahlt'],
        ausstrahlen: ['ausstrahlt'],
        ruhen: ['ruhe'],
        ausruhen: ['ausruhe'],
        blicken: ['blickten'],
        anblicken: ['anblickten'],
        langen: ['lange'],
        anlangen: ['anlange'],
        Ruhe: ['ruhen'],
        fallen: ['fiel'],
        umfallen: ['umfiel'],
        steigen: ['stieg'],
        aufsteigen: ['aufstieg'],
        warten: ['wartet'],
        erklären: ['erklärt'],
        weit: ['weiter'],
        weiten: ['weit'],
        ausweiten: ['ausweitet'],
      }),
    );

  it('never takes the adverb "mal" for a form of malen', () => {
    useTable();
    // Nor once anmalen is known, from opening it in another sentence.
    setParticleVerbs('de', new Map([[particleVerbKey('mal', { particle: 'an' }), 'anmalen']]));
    expect(keys('de', 'Nehmen wir mal an, er irrt sich.')).toEqual(['Nehmen:annehmen', 'wir', 'mal', 'an:annehmen', 'er', 'irrt', 'sich']);
  });

  it('joins a verb with the particle at the end of its clause, with no lookup', () => {
    useTable();
    expect(keys('de', 'Sie fängt morgen an.')).toEqual(['Sie', 'fängt:anfangen', 'morgen', 'an:anfangen']);
    expect(lookupExact).not.toHaveBeenCalled();
  });

  it('the particle belongs to the nearest verb before it', () => {
    useTable();
    expect(keys('de', 'Er nahm das Buch und legte es weg.')).toEqual(['Er', 'nahm', 'das', 'Buch', 'und', 'legte:weglegen', 'es', 'weg:weglegen']);
  });

  it('words joined by "und" may stand between the verb and its particle, another verb may not', () => {
    useTable();
    expect(keys('de', 'Sie sah müde und traurig aus.')).toEqual(['Sie', 'sah:aussehen', 'müde', 'und', 'traurig', 'aus:aussehen']);
    expect(keys('de', 'Er nahm das Buch und stieg weg.')).toEqual(['Er', 'nahm', 'das', 'Buch', 'und', 'stieg', 'weg']);
  });

  it('the second of two particles joined is no verb’s ("auf und ab")', () => {
    useTable();
    expect(keys('de', 'Er geht dort auf und ab.')).toEqual(['Er', 'geht', 'dort', 'auf', 'und', 'ab']);
  });

  it('a particle before "und" ends its clause; "ab und zu" is no particle', () => {
    useTable();
    expect(keys('de', 'Er kommt an und geht.')).toEqual(['Er', 'kommt:ankommen', 'an:ankommen', 'und', 'geht']);
    expect(keys('de', 'Wir gehen dort ab und zu.')).toEqual(['Wir', 'gehen', 'dort', 'ab', 'und', 'zu']);
  });

  it('a word before a noun is the verb only where no verb stands before it', () => {
    useTable();
    expect(keys('de', 'Sie blickten einander lange Zeit an.')).toEqual(['Sie', 'blickten:anblicken', 'einander', 'lange', 'Zeit', 'an:anblicken']);
    expect(keys('de', 'Er nahm Brot an.')).toEqual(['Er', 'nahm:annehmen', 'Brot', 'an:annehmen']);
  });

  it('a plural verb printed as its infinitive, and not a participle', () => {
    useTable();
    expect(keys('de', 'Die sehen gut aus.')).toEqual(['Die', 'sehen:aussehen', 'gut', 'aus:aussehen']);
    expect(keys('de', 'Es sah in die Jahre gekommen aus.')).toEqual(['Es', 'sah:aussehen', 'in', 'die', 'Jahre', 'gekommen', 'aus:aussehen']);
  });

  it('not a capitalised noun, nor a word that is first of all a word of its own', () => {
    useTable();
    expect(keys('de', 'Sie strahlt eine angenehme Ruhe aus.')).toEqual(['Sie', 'strahlt:ausstrahlen', 'eine', 'angenehme', 'Ruhe', 'aus:ausstrahlen']);
    expect(keys('de', 'Er erklärt den Weg.')).toEqual(['Er', 'erklärt', 'den', 'Weg']);
    expect(keys('de', 'Sie wartet weit aus.')).toEqual(['Sie', 'wartet', 'weit', 'aus']);
  });

  it('a preposition before a number is no particle ("fiel um 0,5 Prozent", "auf 219 und")', () => {
    useTable();
    expect(keys('de', 'Der Index fiel um 0,5 Prozent.')).toEqual(['Der', 'Index', 'fiel', 'um', 'Prozent']);
    expect(keys('de', 'Ihre Zahl stieg auf 219 und sank.')).toEqual(['Ihre', 'Zahl', 'stieg', 'auf', 'und', 'sank']);
  });

  it('nothing when the table lacks the joined verb ("Er wartet auf" is not aufwarten)', () => {
    useTable();
    expect(keys('de', 'Er wartet auf.')).toEqual(['Er', 'wartet', 'auf']);
  });
});

describe('learning a joined verb from the dictionary', () => {
  const learn = (language: string, sentence: string, word: string, entry: DictionaryEntry) => {
    const tokens = tokenize(sentence, language);
    return learnParticleVerb(language, tokens, tokens.findIndex((token) => token.text === word), entry);
  };

  it('asks for anfangen once and keeps it when the dictionary has it', async () => {
    lookupExact.mockResolvedValue({ ok: true, entry: { word: 'anfangen', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'to begin' }] } });
    expect(await learn('de', 'Sie fängt morgen an.', 'fängt', verbEntry('fängt', 'fangen'))).toBe('anfangen');
    expect(lookupExact).toHaveBeenCalledWith('de', ['anfangen']);
    expect(keys('de', 'Morgen fängt sie wieder an.')).toContain('fängt:anfangen');
  });

  it('learned ahead of reading, splits the text again once for a batch of verbs, not at each one', async () => {
    vi.useFakeTimers();
    try {
      const { wordSplitting } = await import('../src/app/state');
      const before = wordSplitting.value.count;
      lookupExact.mockImplementation(async (_language, forms) => ({ ok: true, entry: { word: forms[0]!, phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'x' }] } }));
      const ahead = (sentence: string, word: string, lemma: string) => {
        const tokens = tokenize(sentence, 'de');
        return learnParticleVerb('de', tokens, tokens.findIndex((token) => token.text === word), verbEntry(word, lemma), undefined, true);
      };
      expect(await ahead('Sie fängt morgen an.', 'fängt', 'fangen')).toBe('anfangen');
      expect(await ahead('Er ruft sie heute an.', 'ruft', 'rufen')).toBe('anrufen');
      // Known to the tokenizer at once; the page is split again only after the batch.
      expect(keys('de', 'Er ruft sie an.')).toContain('ruft:anrufen');
      expect(wordSplitting.value.count).toBe(before);
      vi.advanceTimersByTime(2000);
      expect(wordSplitting.value.count).toBe(before + 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the plain verb when the dictionary lacks the joined one, and does not ask again', async () => {
    lookupExact.mockResolvedValue({ ok: false, reason: 'not-found' });
    expect(await learn('de', 'Er sieht das Haus an.', 'sieht', verbEntry('sieht', 'sehen'))).toBeNull();
    expect(await learn('de', 'Er sieht das Haus an.', 'sieht', verbEntry('sieht', 'sehen'))).toBeNull();
    expect(lookupExact).toHaveBeenCalledTimes(1);
    expect(keys('de', 'Er sieht das Haus an.')).toContain('sieht');
  });

  it('asks nothing for a preposition with its noun ("Er wartet auf den Bus" is not aufwarten)', async () => {
    expect(await learn('de', 'Er wartet auf den Bus.', 'wartet', verbEntry('wartet', 'warten'))).toBeNull();
    expect(lookupExact).not.toHaveBeenCalled();
  });

  it('Dutch opbellen and Norwegian "ta på seg"', async () => {
    lookupExact.mockResolvedValueOnce({ ok: true, entry: { word: 'opbellen', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'to phone' }] } });
    expect(await learn('nl', 'Hij belt me morgen op.', 'belt', verbEntry('belt', 'bellen'))).toBe('opbellen');
    lookupExact.mockResolvedValueOnce({ ok: true, entry: { word: 'ta på seg', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'to put on' }] } });
    expect(await learn('nb', 'Han tok på seg jakka.', 'tok', verbEntry('tok', 'ta'))).toBe('ta på seg');
    expect(lookupExact).toHaveBeenLastCalledWith('nb', ['ta på seg', 'ta på']);
  });
});
