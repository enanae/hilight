// @vitest-environment node
// Fixed expressions of several words (Ane, 10 Dec: Practice asked "través" in "a través del vidrio" as "bend, turn").
import { describe, expect, it, vi } from 'vitest';
import { expressionAt, expressionInSentence, parseExpressions } from '../src/phrases/expressions';

const { readdirSync, readFileSync } = await vi.importActual<{ readdirSync(path: string): string[]; readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');

const spanish = parseExpressions('a través de\tacross\nsin embargo\thowever\nde repente\tsuddenly\na través\tthrough\n');

describe('the expression a word is read inside', () => {
  it('is the longest that holds it, a word joined with an article counting as its two words', () => {
    const words = ['murmuró', 'Harry', 'a', 'través', 'del', 'vidrio'];
    expect(expressionAt(words, 3, 'es', spanish)).toEqual({ text: 'a través de', definition: 'across', first: 2, last: 4, printed: 'a través del' });
    expect(expressionAt(words, 4, 'es', spanish)?.text).toBe('a través de');
    expect(expressionAt(words, 5, 'es', spanish)).toBeNull();
  });

  it('is found where it starts with a word joined from two, in every language with such words', async () => {
    // Ane, 12 Dec: "Al principio" showed "el principio", principle: "al principio" was never found, nor "al menos".
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await Promise.all(['es', 'fr', 'de'].map(loadGrammarLists));
    const es = parseExpressions('al principio\tat first\nal menos\tat least\n');
    expect(expressionAt(['Al', 'principio', 'fueron'], 1, 'es', es)).toEqual({ text: 'al principio', printed: 'Al principio', definition: 'at first', first: 0, last: 1 });
    expect(expressionAt(['Al', 'principio', 'fueron'], 0, 'es', es)?.text).toBe('al principio');
    expect(expressionAt(['el', 'principio'], 1, 'es', es)).toBeNull();
    expect(expressionAt(['au', 'moins'], 1, 'fr', parseExpressions('au moins\tat least\n'))?.text).toBe('au moins');
    expect(expressionAt(['zum', 'Beispiel'], 1, 'de', parseExpressions('zum beispiel\tfor example\n'))?.text).toBe('zum beispiel');
  });

  it('is found whatever the capitals', () => {
    expect(expressionAt(['Sin', 'embargo', 'vino'], 0, 'es', spanish)?.definition).toBe('however');
  });

  it('is found only standing alone where its words are mostly meant one by one', async () => {
    // "es más" is "is more" far more often than "what's more" (tools/expression-usage-es.json, 12 Dec).
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('nb');
    const es = parseExpressions('es más\t^ furthermore, what\'s more\nsin embargo\thowever\n');
    expect(expressionAt(['Es', 'más'], 0, 'es', es)).toEqual({ text: 'es más', printed: 'Es más', definition: "furthermore, what's more", first: 0, last: 1 });
    expect(expressionAt(['que', 'es', 'más', 'feliz'], 1, 'es', es)).toBeNull();
    expect(expressionAt(['es', 'más'], 1, 'es', es)?.text).toBe('es más');
    // After "and" or "but" it still stands alone; a machine definition keeps its mark after ALONE.
    const nb = parseExpressions('på ny\t^ ~ again; anew\n');
    expect(expressionAt(['og', 'på', 'ny'], 2, 'nb', nb)).toMatchObject({ text: 'på ny', definition: 'again; anew', machine: true });
    expect(expressionAt(['kjøpte', 'på', 'ny', 'bil'], 1, 'nb', nb)).toBeNull();
  });

  it('is none for a word outside every one', () => {
    expect(expressionAt(['el', 'través', 'del', 'barco'], 1, 'es', spanish)).toBeNull();
  });
});

describe('the file of expressions', () => {
  it('is read as expression and definition, one a line', () => {
    expect(parseExpressions('a veces\tsometimes\n\nbad line\n').get('a veces')).toBe('sometimes');
    expect(parseExpressions('a veces\tsometimes\n').size).toBe(1);
  });
});

describe('question words written as two words', () => {
  it('are read as the question word, not word by word (language readiness, 14 Dec: "por que" was "by" and "that")', async () => {
    const { loadExpressions } = await import('../src/phrases/expressions');
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await Promise.all(['pt', 'es'].map(loadGrammarLists));
    const [pt, es] = await Promise.all([loadExpressions('pt'), loadExpressions('es')]);
    expect(expressionAt(['Por', 'que', 'você', 'fez', 'isso'], 0, 'pt', pt, (word) => word)?.definition).toMatch(/^why/);
    expect(expressionAt(['O', 'que', 'é', 'isso'], 1, 'pt', pt, (word) => word)?.definition).toBe('what');
    expect(expressionAt(['No', 'sé', 'por', 'qué', 'se', 'fue'], 3, 'es', es, (word) => word)?.definition).toMatch(/^why/);
  });
});

describe('in a Practice card\'s sentence', () => {
  it('finds the card\'s word inside its expression, once the language\'s file is read', async () => {
    const { loadExpressions } = await import('../src/phrases/expressions');
    await loadExpressions('es');
    const found = expressionInSentence('—Lo sé —murmuró Harry a través del vidrio, aunque no estaba seguro.', 'través', 'es', (key) => key === 'través');
    expect(found?.text).toBe('a través de');
    expect(expressionInSentence('Harry miró a, través del vidrio.', 'través', 'es', (key) => key === 'través')).toBeNull();
  });
});

describe('Practice\'s definition for a word inside an expression', () => {
  it('is the expression\'s, named with it ("a través de: across")', async () => {
    const { entryForSentence } = await import('../src/app/sentence-help');
    const traves = { word: 'través', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: '(uncommon) bend, turn' }] };
    const entry = await entryForSentence(traves, 'través', 'murmuró Harry a través del vidrio.', 'es');
    expect(entry.definitions[0]?.text).toMatch(/^a través de: /);
    expect(entry.definitions[1]?.text).toBe('(uncommon) bend, turn');
  });
});

describe('Norwegian expressions in any form of their first word (Ane, 11 Dec 2026: "slår til" was not outlined)', () => {
  const norwegian = new Map([
    ['slå til', 'to slam, strike'],
    ['be om', 'to ask for'],
    ['ikke lenger', 'no longer, not anymore'],
  ]);
  const formOf = (word: string) => ({ slår: 'slå', ba: 'be', fikk: 'få' })[word] ?? word;

  it('finds a verb expression with its verb in another form', () => {
    expect(expressionAt(['Løven', 'slår', 'til'], 1, 'nb', norwegian, formOf)?.text).toBe('slå til');
    expect(expressionAt(['Flodhest', 'ba', 'om', 'unnskyldning'], 2, 'nb', norwegian, formOf)?.text).toBe('be om');
    expect(expressionAt(['han', 'ikke', 'lenger', 'fikk', 'plass'], 2, 'nb', norwegian, formOf)?.definition).toBe('no longer, not anymore');
  });

  it('finds the reflexive in any person, "not" and short adverbs inside, and any words for "*" (Ane, 11 Dec 2026)', () => {
    const more = new Map([
      ['se seg for', 'watch out'],
      ['være lei seg', 'be sorry'],
      ['be * om', 'ask someone for'],
      ['ikke * lenger', 'no longer'],
    ]);
    const forms = (word: string) => ({ så: 'se', er: 'være', ba: 'be' })[word] ?? word;
    const seg = expressionAt(['Han', 'så', 'seg', 'ikke', 'for'], 1, 'nb', more, forms);
    expect(seg?.text).toBe('se seg for');
    expect(seg?.definition).toBe('(not) watch out');
    expect([seg?.first, seg?.last]).toEqual([1, 4]);
    expect(expressionAt(['Jeg', 'er', 'lei', 'meg'], 2, 'nb', more, forms)?.text).toBe('være lei seg');
    expect(expressionAt(['Hun', 'ba', 'den', 'gamle', 'mannen', 'om', 'hjelp'], 5, 'nb', more, forms)?.text).toBe('be … om');
    expect(expressionAt(['han', 'er', 'ikke', 'sulten', 'lenger'], 4, 'nb', more, forms)?.text).toBe('ikke … lenger');
    // Not a word that only stands inside it, nor across a word that is no adverb.
    expect(expressionAt(['Han', 'så', 'seg', 'ikke', 'for'], 3, 'nb', more, forms)).toBeNull();
    expect(expressionAt(['Han', 'så', 'seg', 'rundt', 'for', 'sikkerhets', 'skyld'], 4, 'nb', more, forms)).toBeNull();
  });

  it('does not in Spanish, where a verb and the word after it are mostly their own words', () => {
    const spanish = new Map([['ir de', 'to be about']]);
    expect(expressionAt(['se', 'fue', 'de', 'su', 'casa'], 1, 'es', spanish, () => 'ir')).toBeNull();
  });

  it('says when its definition is a machine translation, and which printed words it takes', () => {
    const norwegian = parseExpressions('få lov til *\t~ be allowed to\nlete etter #\t~ look for\n');
    const allowed = expressionAt(['Men', 'de', 'fikk', 'ikke', 'lov', 'til', 'å', 'gå'], 4, 'nb', norwegian, (word) => (word === 'fikk' ? ['få'] : [word]));
    expect(allowed).toMatchObject({ text: 'få lov til', definition: '(not) be allowed to', machine: true, printed: 'fikk ikke lov til' });
    const lookedFor = expressionAt(['det', 'hun', 'lette', 'etter'], 3, 'nb', norwegian, (word) => (word === 'lette' ? ['lette', 'lete'] : [word]));
    expect(lookedFor?.definition).toBe('look for');
  });
});

describe('German expressions written with the verb last (14 Dec)', () => {
  const de = parseExpressions('zur verfügung stellen\tto make available\nan sein\tto be on\ndas letzte sein\tto be the last straw\nsorgen für\tto take care of\n');
  const formOf = (word: string) => ({ stellt: ['stellen'], gestellt: ['stellen'], seinem: ['sein'], ist: ['sein'], sorgte: ['sorgen'] })[word] ?? [word];

  it('are found with the verb first and words between, or the rest first and the verb in any form', () => {
    expect(expressionAt(['Er', 'stellt', 'ihm', 'das', 'Geld', 'zur', 'Verfügung'], 1, 'de', de, formOf)).toMatchObject({ text: 'zur verfügung stellen', printed: 'stellt ihm das Geld zur Verfügung' });
    expect(expressionAt(['Er', 'stellt', 'zur', 'Verfügung'], 3, 'de', de, formOf)?.text).toBe('zur verfügung stellen');
    expect(expressionAt(['wurde', 'zur', 'Verfügung', 'gestellt'], 3, 'de', de, formOf)?.text).toBe('zur verfügung stellen');
  });

  it('take a reflexive verb with its pronoun after it, in any person, and a joined verb with its particle at the clause end (17 Dec)', async () => {
    // Held-out German novels: "setzte sich", "sah sich im Zimmer um", "es handelte sich um" were never found.
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('de');
    const de = parseExpressions('sich setzen\tto sit down\nsich umsehen\tto look around\nsich handeln um\tto be about\nsich hüten\tto be wary\nsich aufsetzen\tto sit up\nsich schonen\tto take care of oneself\n');
    const formOf = (word: string) => ({ setzte: ['setzen'], gesetzt: ['setzen'], sah: ['sehen'], handelte: ['handeln'], hüte: ['hüten'], schon: ['schonen'] })[word] ?? [word];
    expect(expressionAt(['Sie', 'setzte', 'sich', 'auf', 'den', 'Bettrand'], 1, 'de', de, formOf)).toMatchObject({ text: 'sich setzen', printed: 'setzte sich' });
    expect(expressionAt(['als', 'er', 'sich', 'setzte'], 3, 'de', de, formOf)?.text).toBe('sich setzen');
    expect(expressionAt(['Sie', 'hat', 'sich', 'gesetzt'], 3, 'de', de, formOf)?.text).toBe('sich setzen');
    expect(expressionAt(['Er', 'sah', 'sich', 'im', 'Zimmer', 'um'], 1, 'de', de, formOf)).toMatchObject({ text: 'sich umsehen', printed: 'sah sich im Zimmer um' });
    expect(expressionAt(['Es', 'handelte', 'sich', 'um', 'einen', 'Fehler'], 1, 'de', de, formOf)).toMatchObject({ text: 'sich handeln um', printed: 'handelte sich um' });
    expect(expressionAt(['Ich', 'hüte', 'mich', 'davor'], 1, 'de', de, formOf)?.text).toBe('sich hüten');
  });

  it('take no reflexive verb turned to the front whose clause ends in a joined verb particle (20 Dec)', async () => {
    // "Ich lese mir selbst vor" is vorlesen, to read aloud: it showed sich lesen, "to read" (word panel check).
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('de');
    const de = parseExpressions('sich lesen\tto read (of a text)\nsich setzen\tto sit down\n');
    const formOf = (word: string) => ({ lese: ['lesen'], setzte: ['setzen'] })[word] ?? [word];
    expect(expressionAt(['Ich', 'lese', 'mir', 'selbst', 'vor'], 2, 'de', de, formOf)).toBeNull();
    expect(expressionAt(['Ich', 'lese', 'mir', 'selbst', 'vor'], 1, 'de', de, formOf)).toBeNull();
    expect(expressionAt(['Sie', 'setzte', 'sich', 'auf', 'den', 'Bettrand'], 1, 'de', de, formOf)?.text).toBe('sich setzen');
  });

  it('take no particle that does not end its clause, no word spelt as the bare stem, nor words past "und" (17 Dec)', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('de');
    const de = parseExpressions('sich aufsetzen\tto sit up\nsich schonen\tto take care of oneself\nsich freuen\tto be glad\n');
    const formOf = (word: string) => ({ setzte: ['setzen'], schon: ['schonen'], freuen: ['freuen'], beschäftigte: ['beschäftigen'] })[word] ?? [word];
    expect(expressionAt(['Sie', 'setzte', 'sich', 'auf', 'den', 'Bettrand'], 1, 'de', de, formOf)).toBeNull();
    expect(expressionAt(['das', 'sich', 'schon', 'oft', 'wiederholt', 'hatte'], 2, 'de', de, formOf)).toBeNull();
    expect(expressionAt(['sich', 'zu', 'freuen', 'und', 'beschäftigte', 'sich'], 2, 'de', de, formOf)?.printed).toBe('sich zu freuen');
    // The reflexive belongs to a preposition before it, or to the infinitive after it at the clause end.
    const more = parseExpressions('sich sprechen\tto talk to oneself\nsich fühlen\tto feel\n');
    const forms = (word: string) => ({ sprach: ['sprechen'], fühlte: ['fühlen'] })[word] ?? [word];
    expect(expressionAt(['sprach', 'er', 'vor', 'sich', 'hin'], 0, 'de', more, forms)).toBeNull();
    expect(expressionAt(['fühlte', 'nur', 'Ahnung', 'sich', 'regen'], 0, 'de', more, forms)).toBeNull();
    expect(expressionAt(['fühlte', 'er', 'sich', 'müde'], 0, 'de', more, forms)?.text).toBe('sich fühlen');
  });

  it('are found from a verb and one grammar word in any form ("sorgte für")', () => {
    expect(expressionAt(['Das', 'sorgte', 'für', 'Ärger'], 1, 'de', de, formOf)?.text).toBe('sorgen für');
  });

  it('are not found from a possessive read as a verb ("an seinem"), nor from "sein" with one word of its own', () => {
    expect(expressionAt(['an', 'seinem', 'Hang'], 0, 'de', de, formOf)).toBeNull();
    expect(expressionAt(['Das', 'ist', 'das', 'letzte', 'Gebiet'], 1, 'de', de, formOf)).toBeNull();
  });
});

describe('Dutch expressions: the verb last, as in German (text/verbs.ts)', () => {
  const nl = parseExpressions('nodig hebben\tto need\nte weten\tto wit\n');
  const formsOf = (word: string) => ({ heb: ['hebben'], hebben: ['hebben'], weet: ['weten'] })[word] ?? [word];

  it('finds "nodig hebben" with the verb first ("heb je toestemming nodig")', () => {
    expect(expressionAt(['dan', 'heb', 'je', 'toestemming', 'nodig'], 1, 'nl', nl, formsOf)?.text).toBe('nodig hebben');
  });

  it('the infinitive marker alone before the verb makes no verb\'s expression: "weet te" is not "te weten"', () => {
    expect(expressionAt(['hij', 'weet', 'te', 'ontsnappen'], 1, 'nl', nl, formsOf)).toBeNull();
  });
});

describe('expressions in a book in older spelling', () => {
  // Hamsun's Sult (14 Dec): "satte sig ned", "søgte efter" were never found; the lists hold today's spelling.
  it('are found with each printed word read in today\'s spelling', async () => {
    const { setFormTable, setOlderSpelling } = await import('../src/forms/registry');
    const { parseFormTable } = await import('../src/forms/table');
    setFormTable('nb', parseFormTable(['#hilight-forms 1 lemma-edits', 'etter 0', 'seg 0', 'meg 0', 'ned 0'].join('\n') + '\n'));
    const nb = parseExpressions('sette seg ned\tto sit down\nsøke etter #\tto look for\n');
    const formOf = (word: string) => ({ satte: 'sette', søkte: 'søke', søgte: 'søke' })[word] ?? word;
    try {
      expect(expressionAt(['han', 'satte', 'sig', 'ned'], 2, 'nb', nb, formOf)).toBeNull();
      setOlderSpelling('nb', true);
      expect(expressionAt(['han', 'satte', 'sig', 'ned'], 2, 'nb', nb, formOf)).toMatchObject({ text: 'sette seg ned', printed: 'satte sig ned' });
      expect(expressionAt(['jeg', 'søgte', 'efter'], 2, 'nb', nb, formOf)?.text).toBe('søke etter');
    } finally {
      setOlderSpelling('nb', false);
      setFormTable('nb', null);
    }
  });

  // Markens grøde (14 Dec): "idag", "istand", "bære sig ad" were one word then, or "ad" for today's "at".
  it('reads a word written as one then as today\'s two ("istand": i stand)', async () => {
    const { setFormTable, setOlderSpelling } = await import('../src/forms/registry');
    const { parseFormTable } = await import('../src/forms/table');
    setFormTable('nb', parseFormTable(['#hilight-forms 1 lemma-edits', 'i 0', 'stand 0', 'dag 0', 'at 0', 'seg 0'].join('\n') + '\n'));
    const nb = parseExpressions('i dag\ttoday\nvære i stand til\table to\nbære seg at\tto behave\n');
    const formOf = (word: string) => ({ er: 'være', bar: 'bære' })[word] ?? word;
    setOlderSpelling('nb', true);
    try {
      expect(expressionAt(['han', 'kom', 'idag'], 2, 'nb', nb, formOf)).toMatchObject({ text: 'i dag', printed: 'idag' });
      expect(expressionAt(['han', 'er', 'istand', 'til', 'det'], 1, 'nb', nb, formOf)?.text).toBe('være i stand til');
      expect(expressionAt(['hvordan', 'bære', 'sig', 'ad'], 1, 'nb', nb, formOf)?.text).toBe('bære seg at');
      // Never half of such a word: "bragt istand" is no bringe i (to bring into).
      expect(expressionAt(['var', 'bragt', 'istand'], 1, 'nb', parseExpressions('bringe i\tto bring into\n'), (word) => ({ bragt: 'bringe' })[word] ?? word)).toBeNull();
    } finally {
      setOlderSpelling('nb', false);
      setFormTable('nb', null);
    }
  });
});

describe('a reflexive verb in an expression', () => {
  // Undset's Jenny (14 Dec): "vendte sig til" was read as vende til, "en liten trap ned" as trappe ned.
  const nb = parseExpressions('vende til\tto turn to\nsette seg\tto sit down\ntrappe ned\tto scale down\nbe om\tto ask for\nha det\tgoodbye\n');
  const formOf = (word: string) => ({ vendte: 'vende', satte: 'sette', trap: 'trappe', ba: 'be', hadde: 'ha' })[word] ?? word;

  it('keeps its reflexive: the verb without it is another expression', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('nb');
    expect(expressionAt(['hun', 'vendte', 'seg', 'til', 'ham'], 1, 'nb', nb, formOf)).toBeNull();
    // An object pronoun still stands inside: "hun ba meg om" is be om.
    expect(expressionAt(['hun', 'ba', 'meg', 'om', 'det'], 1, 'nb', nb, formOf)?.text).toBe('be om');
  });

  it('is found in any form of the verb, where another pronoun is not', () => {
    expect(expressionAt(['han', 'satte', 'seg'], 1, 'nb', nb, formOf)?.text).toBe('sette seg');
    expect(expressionAt(['hadde', 'det', 'vært'], 0, 'nb', nb, formOf)).toBeNull();
  });

  // Counted in reviews and messages, 28 Dec 2026: "jeg" is often left out there.
  it.each([
    ['nb', 'glede seg til\tto look forward to\ngi seg\tto give up\n', { gleder: 'glede', gledet: 'glede', gir: 'gi' },
      ['gleder meg til helgen', 'og har gledet meg til helgen'], ['gir meg boken', 'gi meg boken', 'det gleder meg']],
    ['da', 'glæde sig til\tto look forward to\nvise sig\tto turn out\n', { glæder: 'glæde', vis: 'vise' },
      ['glæder mig til weekenden'], ['vis mig vejen']],
    ['sv', 'förvänta sig\tto expect\nge sig\tto give up\n', { förväntade: 'förvänta', förväntat: 'förvänta', gav: 'ge' },
      ['förväntade mig mer', 'hade förväntat mig mer'], ['gav mig boken']],
    ['de', 'sich fühlen\tto feel\nsich erinnern\tto remember\n', { fühle: 'fühlen', erinnere: 'erinnern', erinnert: 'erinnern' },
      ['fühle mich wohl', 'und fühle mich wohl'], ['erinnere mich morgen', 'erinnert mich daran']],
    ['nl', 'zich voelen\tto feel\nzich herinneren\tto remember\n', { voel: 'voelen', herinner: 'herinneren' },
      ['voel me goed'], ['herinner me eraan']],
  ])('is found in %s where a message leaves its subject out, not where somebody else does it', async (language, list, forms, found, not) => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists(language);
    const expressions = parseExpressions(list);
    const form = (word: string) => (forms as Record<string, string>)[word] ?? word;
    const anyIn = (sentence: string) => sentence.split(' ').some((_, at, words) => expressionAt(words, at, language, expressions, form));
    expect(found.filter((sentence) => !anyIn(sentence))).toEqual([]);
    expect(not.filter(anyIn)).toEqual([]);
  });

  // Until 28 Dec 2026 a phrase listed with "sich" was looked for at "sich" alone, and "Ich habe mich gefreut" was missed.
  it.each([
    ['de', 'sich freuen\tto be glad\nsich finden\tto be found\nsich schonen\tto rest\nsich gleichen\tto be alike\n', { gefreut: 'freuen', gefunden: 'finden', schon: 'schonen', gleiche: 'gleichen' },
      ['ich habe mich gefreut', 'weil wir uns gefreut haben', 'ich kann mich nicht freuen', 'er hat sich gestern sehr gefreut'],
      ['er hat mich gefunden', 'ich habe es für mich gefunden', 'ich habe mir schon ein buch gekauft', 'ich habe mir die gleiche Tasse gekauft', 'er hat sich schon ein buch gekauft']],
    ['nl', 'zich vergissen\tto be mistaken\nzich houden\tto keep to\n', { vergist: 'vergissen', houdt: 'houden' },
      ['ik heb me vergist', 'als je je vergist'],
      ['hij heeft me vergist', 'je houdt van boeken', 'je collectie als je houdt van boeken']],
  ])('is found in %s with its pronoun before the verb, in any person', async (language, list, forms, found, not) => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists(language);
    const expressions = parseExpressions(list);
    const form = (word: string) => (forms as Record<string, string>)[word] ?? word;
    const anyIn = (sentence: string) => sentence.split(' ').some((_, at, words) => expressionAt(words, at, language, expressions, form));
    expect(found.filter((sentence) => !anyIn(sentence))).toEqual([]);
    expect(not.filter(anyIn)).toEqual([]);
  });

  it('is not read where a noun stands', () => {
    expect(expressionAt(['en', 'liten', 'trap', 'ned', 'til', 'vannet'], 2, 'nb', nb, formOf)).toBeNull();
    expect(expressionAt(['vi', 'trap', 'ned'], 1, 'nb', nb, formOf)?.text).toBe('trappe ned');
  });
});

describe('a Spanish reflexive verb, written joined in the dictionary', () => {
  // Niebla (14 Dec): "me había dado cuenta de" was dar cuenta de, to finish off; it is darse cuenta, to realise.
  const es = parseExpressions('darse cuenta\tto realise\ndar cuenta de\tto finish off\nno importa\tit does not matter\n');
  const formOf = (word: string) => ({ dado: 'dar', dio: 'dar', dándose: 'dar', había: 'haber', nos: 'no' })[word] ?? word;

  it('is found with its pronoun before the verb, helping verbs between, in any person', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('es');
    expect(expressionAt(['no', 'me', 'había', 'dado', 'cuenta', 'de', 'eso'], 3, 'es', es, formOf)).toMatchObject({ text: 'darse cuenta', printed: 'me había dado cuenta', first: 1 });
    expect(expressionAt(['ella', 'se', 'dio', 'cuenta'], 2, 'es', es, formOf)?.text).toBe('darse cuenta');
    expect(expressionAt(['dándose', 'cuenta'], 0, 'es', es, formOf)?.text).toBe('darse cuenta');
  });

  it('is not found without its pronoun', () => {
    expect(expressionAt(['ya', 'dio', 'cuenta', 'de', 'la', 'cena'], 1, 'es', es, formOf)?.text).toBe('dar cuenta de');
  });

  it('leaves a pronoun its own word', () => {
    expect(expressionAt(['nos', 'importa'], 0, 'es', es, formOf)).toBeNull();
  });
});

describe('an Italian reflexive verb', () => {
  // 14 Dec, modern Italian text: "mi fanno male" is "they hurt me", not farsi male ("mi faccio male").
  const it_ = parseExpressions('farsi male\tto hurt oneself\n');
  const formOf = (word: string) => ({ fanno: 'fare', faccio: 'fare', fece: 'fare' })[word] ?? word;

  it('is found where the pronoun and the verb are in the same person', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('it');
    expect(expressionAt(['mi', 'faccio', 'male'], 1, 'it', it_, formOf)?.text).toBe('farsi male');
    expect(expressionAt(['si', 'fece', 'male'], 1, 'it', it_, formOf)?.text).toBe('farsi male');
    expect(expressionAt(['mi', 'fanno', 'male'], 1, 'it', it_, formOf)).toBeNull();
  });
});

describe('another form of an expression\'s first word', () => {
  // Portuguese news, 14 Dec: "melhor dia" was read as bom dia (good morning): only a verb is found in another form.
  it('counts only where the expression starts with a verb', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('pt');
    const pt = parseExpressions('bom dia\tgood morning\nlevar em conta\tto take into account\n');
    const formOf = (word: string) => ({ melhor: 'bom', leva: 'levar' })[word] ?? word;
    expect(expressionAt(['o', 'melhor', 'dia'], 1, 'pt', pt, formOf)).toBeNull();
    expect(expressionAt(['ele', 'leva', 'em', 'conta'], 1, 'pt', pt, formOf)?.text).toBe('levar em conta');
  });
});


describe('a French expression on the page', () => {
  // 14 Dec: the page splits "l'origine" and "vis-à-vis", so "à l'origine" and "vis-à-vis de" were never found.
  const fr = parseExpressions("à l'origine\tat first\nvis-à-vis de\ttowards\nest-ce que\tis it that\nse rendre compte\tto realise\n");
  const formOf = (word: string) => ({ rendu: 'rendre', rend: 'rendre' })[word] ?? word;

  it('is found with its elided article and its hyphens, as printed', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('fr');
    expect(expressionAt(['à', "l'origine", 'du', 'projet'], 1, 'fr', fr, formOf)).toMatchObject({ text: "à l'origine", printed: "à l'origine" });
    expect(expressionAt(['vis', '-à', '-vis', 'de', 'lui'], 0, 'fr', fr, formOf)).toMatchObject({ text: 'vis-à-vis de', printed: 'vis-à-vis de' });
    expect(expressionAt(["c'est", 'ce', 'que'], 1, 'fr', fr, formOf)).toBeNull();
  });

  it('is a reflexive verb with its pronoun apart, as French writes it', () => {
    expect(expressionAt(['il', "s'est", 'rendu', 'compte'], 2, 'fr', fr, formOf)).toMatchObject({ text: 'se rendre compte', printed: "s'est rendu compte" });
    expect(expressionAt(['il', 'rend', 'compte'], 1, 'fr', fr, formOf)).toBeNull();
  });

  it('takes "s\'" before "il" for "if" (29 Dec: Practice asked "s\'il pouvait" as "se pouvoir", to be possible)', () => {
    const possible = parseExpressions('se pouvoir\tto be possible\n');
    const infinitive = (word: string) => ({ pouvait: 'pouvoir', peut: 'pouvoir' })[word] ?? word;
    expect(expressionAt(['demandait', "s'il", 'pouvait'], 2, 'fr', possible, infinitive)).toBeNull();
    expect(expressionAt(['il', 'se', 'peut'], 2, 'fr', possible, infinitive)?.text).toBe('se pouvoir');
  });
});

describe('Norwegian readings in Ane\'s modern books (14 Dec)', () => {
  it('reads "la meg" and "lot seg" before an infinitive as letting, not legge seg or late seg', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('nb');
    const { setFormTable } = await import('../src/forms/registry');
    const { parseFormTable } = await import('../src/forms/table');
    setFormTable('nb', parseFormTable(['#hilight-forms 1 lemma-edits', 'gjette 6r', 'lure 4r'].join('\n') + '\n'));
    const nb = parseExpressions('legge seg\tto lie down\nlate seg\tto idle\n');
    const formOf = (word: string) => ({ la: ['legge', 'late'], lot: ['late'] })[word] ?? [word];
    try {
      expect(expressionAt(['La', 'meg', 'gjette'], 0, 'nb', nb, formOf)).toBeNull();
      expect(expressionAt(['Hun', 'lot', 'seg', 'ikke', 'lure'], 1, 'nb', nb, formOf)).toBeNull();
      expect(expressionAt(['Harry', 'la', 'seg', 'bakover'], 1, 'nb', nb, formOf)?.text).toBe('legge seg');
    } finally {
      setFormTable('nb', null);
    }
  });

  it('never reads a spelling as a form that real text never uses it as ("før dere" is not føre seg; "Sett deg!" is sette seg)', async () => {
    const { setWordTypes, parseWordTypes } = await import('../src/dictionary/word-types');
    setWordTypes('nb', parseWordTypes('før conjunction preposition adverb\nsett verb@se adjective\n'));
    const nb = parseExpressions('føre seg\tto behave\nsette seg\tto sit down\n');
    const formOf = (word: string) => ({ før: ['før', 'føre'], sett: ['se', 'sette'] })[word] ?? [word];
    try {
      expect(expressionAt(['vi', 'må', 'gå', 'før', 'dere', 'kommer'], 3, 'nb', nb, formOf)).toBeNull();
      expect(expressionAt(['Jeg', 'har', 'sett', 'deg'], 2, 'nb', nb, formOf)).toBeNull();
      expect(expressionAt(['Sett', 'deg'], 0, 'nb', nb, formOf)?.text).toBe('sette seg');
      // In a command, "me" and "us" are never the reflexive: only the person spoken to is (28 Dec 2026).
      expect(expressionAt(['Sett', 'meg'], 0, 'nb', nb, formOf)).toBeNull();
    } finally {
      setWordTypes('nb', new Map());
    }
  });

  it('does not end an expression in the first half of a joined word that begins a longer one ("stare all\'aria aperta")', () => {
    const it_ = parseExpressions("stare a\tto keep on doing\nall'aria aperta\toutdoors\n");
    expect(expressionAt(['Mi', 'piace', 'stare', "all'aria", 'aperta'], 2, 'it', it_)).toBeNull();
    expect(expressionAt(['Mi', 'piace', 'stare', "all'aria", 'aperta'], 3, 'it', it_)?.text).toBe("all'aria aperta");
    expect(expressionAt(['stare', 'a', 'guardare'], 0, 'it', it_)?.text).toBe('stare a');
  });

  it('reads a "not" inside an expression only where it has a verb to negate ("noch nicht einmal" is not noch einmal)', async () => {
    const { setFormTable } = await import('../src/forms/registry');
    const { parseFormTable } = await import('../src/forms/table');
    setFormTable('de', parseFormTable(['#hilight-forms 1 lemma-edits', 'finden 4e 3d'].join('\n') + '\n'));
    const de = parseExpressions('noch einmal\tagain\ndies und das\tthis and that\nstatt finden\tto take place\n');
    try {
      expect(expressionAt(['Noch', 'nicht', 'einmal', 'Harry'], 0, 'de', de)).toBeNull();
      expect(expressionAt(['dies', 'nicht', 'und', 'das'], 0, 'de', de)).toBeNull();
      expect(expressionAt(['statt', 'nicht', 'finden'], 0, 'de', de)?.definition).toBe('(not) to take place');
    } finally {
      setFormTable('de', null);
    }
  });

  it('reads a word after a verb that real text follows with a noun as that noun ("finne spor av")', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('nb');
    const nb = parseExpressions('spore av\tto derail\n');
    const formOf = (word: string) => (word === 'spor' ? ['spor', 'spore'] : [word]);
    expect(expressionAt(['de', 'ser', 'spor', 'av', 'blod'], 2, 'nb', nb, formOf)).toBeNull();
  });
});

describe('French readings in a modern novel (14 Dec)', () => {
  it('finds a verb\'s -ant form after "en" and leaves a command that begins a phrase with "de"', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('fr');
    const fr = parseExpressions("jeter un coup d'œil\tto glance\nau pied\tto heel!\n");
    const formOf = (word: string) => (word === 'jetant' ? ['jeter'] : [word]);
    expect(expressionAt(['dit', 'Harry', 'en', 'jetant', 'un', 'coup', "d'œil"], 3, 'fr', fr, formOf)?.text).toBe("jeter un coup d'œil");
    expect(expressionAt(['au', 'pied', 'de', "l'escalier"], 1, 'fr', fr, formOf)).toBeNull();
    expect(expressionAt(['au', 'pied', "d'un", 'arbre'], 1, 'fr', fr, formOf)).toBeNull();
    expect(expressionAt(['Au', 'pied'], 1, 'fr', fr, formOf)?.text).toBe('au pied');
  });
});

describe('expressions in Swedish, Danish, Dutch, Russian, Polish, Finnish and Turkish (Round 4, 14 Dec)', () => {
  it('has a file of them for each language', async () => {
    const { loadExpressions } = await import('../src/phrases/expressions');
    for (const [language, expression] of [['sv', 'till exempel'], ['da', 'på grund af'], ['nl', 'in plaats van'], ['ru', 'в течение'], ['pl', 'na pewno'], ['fi', 'tällä hetkellä'], ['tr', 'bir şey']] as const) {
      expect((await loadExpressions(language)).has(expression), `${language}: ${expression}`).toBe(true);
    }
  });

  it('finds a verb expression in another form, with its own reflexive in any person', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await Promise.all(['sv', 'da', 'pl'].map((language) => loadGrammarLists(language)));
    const swedish = parseExpressions('känna sig\tto feel (a particular way)\nslå sig ner\tto sit down\nta upp\tto pick up\n');
    const svForm = (word: string) => ({ känt: 'känna', slog: 'slå', tog: 'ta' })[word] ?? word;
    expect(expressionAt(['han', 'hade', 'känt', 'sig', 'dum'], 2, 'sv', swedish, svForm)?.text).toBe('känna sig');
    expect(expressionAt(['jag', 'slog', 'mig', 'ner'], 1, 'sv', swedish, svForm)?.text).toBe('slå sig ner');
    expect(expressionAt(['Han', 'tog', 'upp', 'arbetet'], 1, 'sv', swedish, svForm)?.text).toBe('ta upp');
    // "Hon gav mig" is not a reflexive: another person's pronoun stands for "sig" only after its own subject.
    expect(expressionAt(['hon', 'slog', 'mig', 'ner'], 1, 'sv', swedish, svForm)).toBeNull();
    const danish = parseExpressions('bestå af\tconsist of\n');
    expect(expressionAt(['der', 'består', 'af', 'sten'], 1, 'da', danish, (word) => (word === 'består' ? 'bestå' : word))?.text).toBe('bestå af');
    const polish = parseExpressions('mieć na imię\tto be called\n');
    expect(expressionAt(['a', 'jak', 'ma', 'na', 'imię'], 2, 'pl', polish, (word) => (word === 'ma' ? 'mieć' : word))?.text).toBe('mieć na imię');
  });

  it('reads a Russian expression that is no verb as written, also without the dots of ё', () => {
    const russian = parseExpressions('то есть\tthat is\nвсё равно\tall the same\nиметь в виду\tto mean\n');
    const formOf = (word: string) => ({ тем: 'то', все: 'всё', имею: 'иметь' })[word] ?? word;
    expect(expressionAt(['то', 'есть', 'пятиглавый'], 0, 'ru', russian, formOf)?.text).toBe('то есть');
    expect(expressionAt(['Между', 'тем', 'есть', 'наука'], 1, 'ru', russian, formOf)).toBeNull();
    expect(expressionAt(['мне', 'все', 'равно'], 1, 'ru', russian, formOf)?.text).toBe('всё равно');
    expect(expressionAt(['я', 'имею', 'в', 'виду'], 1, 'ru', russian, formOf)?.text).toBe('иметь в виду');
  });

  it('reads the Finnish "not", a verb with persons, in its own form only', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('fi');
    const finnish = parseExpressions('ei käy\tno way\nolla pakko\tto have to\n');
    const formOf = (word: string) => ({ en: 'ei', on: 'olla' })[word] ?? word;
    expect(expressionAt(['Ei', 'käy'], 0, 'fi', finnish, formOf)?.text).toBe('ei käy');
    expect(expressionAt(['toista', 'kertaa', 'en', 'käy'], 2, 'fi', finnish, formOf)).toBeNull();
    expect(expressionAt(['jos', 'on', 'pakko'], 1, 'fi', finnish, formOf)?.text).toBe('olla pakko');
  });

  it('finds an exclamation only where it stands alone', () => {
    const finnish = parseExpressions('voi sentään\t^ oh dear!\n');
    expect(expressionAt(['Voi', 'sentään'], 0, 'fi', finnish)?.text).toBe('voi sentään');
    expect(expressionAt(['lausahduksen', 'voi', 'sentään', 'rajata'], 1, 'fi', finnish)).toBeNull();
  });
});

describe('expressions in Hindi, Vietnamese, Arabic and Thai (14 Dec)', () => {
  it('has a file of them for each language, written as the page parts its words', async () => {
    const { loadExpressions } = await import('../src/phrases/expressions');
    for (const [language, expression] of [['hi', 'के लिए'], ['vi', 'tuy nhiên'], ['ar', 'من دون'], ['th', 'ทุก คน']] as const) {
      expect((await loadExpressions(language)).has(expression), `${language}: ${expression}`).toBe(true);
    }
    // A Hindi spelling without its nuqta takes the definition of the spelling with it.
    expect((await loadExpressions('hi')).get('के मुताबिक')).toBe('according to');
    // A Vietnamese word of two syllables that is also a noun is read as a word, not pinned to its pronoun sense.
    expect((await loadExpressions('vi')).has('cán bộ')).toBe(false);
    expect((await loadExpressions('vi')).get('có thể')).toMatch(/^can/);
    // Arabic connectives Wiktionary lacks, written for HiLight (tools/expressions-own-ar.txt).
    expect((await loadExpressions('ar')).get('من خلال')).toBe('through; by means of');
    expect((await loadExpressions('ar')).get('من قبل')).toMatch(/^before, earlier; by/);
  });

  it('finds a Hindi postposition of two words, and an Arabic one in a fully vowelled book', () => {
    const hindi = parseExpressions('के लिए\tfor\n');
    expect(expressionAt(['बच्चों', 'के', 'लिए', 'किताब'], 1, 'hi', hindi)?.text).toBe('के लिए');
    const arabic = parseExpressions('من دون\twithout\n');
    expect(expressionAt(['مِنْ', 'دُونِ', 'مَاءٍ'], 0, 'ar', arabic)?.text).toBe('من دون');
  });

  it('finds an Arabic expression whose later word is printed without hamza (من اجل, قبل ان)', () => {
    const arabic = parseExpressions('من أجل\tfor, in order to\nقبل أن\tbefore (doing)\n');
    expect(expressionAt(['من', 'اجل', 'السلام'], 0, 'ar', arabic)?.text).toBe('من أجل');
    expect(expressionAt(['قبل', 'ان', 'يذهب'], 0, 'ar', arabic)?.text).toBe('قبل أن');
    expect(expressionAt(['من', 'اخل', 'السلام'], 0, 'ar', arabic)).toBeNull();
  });

  it('does not end a Vietnamese expression inside a word of two syllables ("có điều kiện" is not "có điều")', () => {
    const vietnamese = parseExpressions('có điều\tyet; but\n');
    expect(expressionAt(['nhiều', 'gia đình', 'có', 'điều kiện'], 2, 'vi', vietnamese)).toBeNull();
    expect(expressionAt(['có', 'điều', 'anh', 'ấy', 'không', 'đến'], 0, 'vi', vietnamese)?.text).toBe('có điều');
  });

  it('finds a Thai expression across the words the page parts it into', () => {
    const thai = parseExpressions('ทุก คน\teveryone, everybody\n');
    expect(expressionAt(['แล้ว', 'ทุก', 'คน', 'ก็', 'หัวเราะ'], 1, 'th', thai)?.text).toBe('ทุก คน');
  });
});

describe('expressions in English (14 Dec)', () => {
  it('reads a verb that is also a noun as the noun after "the", "a" or a preposition', () => {
    const english = parseExpressions('call for\tTo ask for.\nbook on\tTo register (for duty).\nlook at\tTo observe or watch.\n');
    expect(expressionAt(['except', 'the', 'call', 'for', 'statehood'], 2, 'en', english)).toBeNull();
    expect(expressionAt(['writing', 'a', 'book', 'on', 'chess'], 2, 'en', english)).toBeNull();
    expect(expressionAt(['we', 'call', 'for', 'help'], 1, 'en', english)?.text).toBe('call for');
  });

  it('does not end an expression before a hyphen that joins the next word to its last', () => {
    const english = parseExpressions('with a bullet\tThat has entered the charts in a high position.\n');
    expect(expressionAt(['with', 'a', 'bullet', '-hole'], 0, 'en', english)).toBeNull();
  });

  it('keeps the plainer definitions read in real text, and leaves idioms of common words for where they stand alone', async () => {
    const { loadExpressions } = await import('../src/phrases/expressions');
    const english = await loadExpressions('en');
    expect(english.get('the same')).toBe('identical; not different');
    expect(english.get('pass by')).toMatch(/^\^ /);
    expect(english.get('like to')).toMatch(/^\^ /);
    expect(english.get('burn the midnight oil')).toMatch(/^to work/);
  });
});

describe('wrong marks found in held-out news and novels (15 Dec)', () => {
  it('never starts inside a contraction or after an elided article', () => {
    const pt = parseExpressions('o que\twhat\n');
    expect(expressionAt(['mais', 'do', 'que', 'parece'], 2, 'pt', pt)).toBeNull();
    expect(expressionAt(['e', 'o', 'que', 'disse'], 2, 'pt', pt)?.text).toBe('o que');
    const it = parseExpressions('lo stesso\tanyway\naltro che\tso much for\n');
    expect(expressionAt(['nello', 'stesso', 'anno'], 1, 'it', it)).toBeNull();
    expect(expressionAt(["l'altro", 'che', 'resta'], 1, 'it', it)).toBeNull();
  });

  it('keeps an expression after an elided word that is no article', () => {
    expect(expressionAt(["d'un", 'autre', 'côté'], 1, 'fr', parseExpressions('un autre\tanother\n'))?.text).toBe('un autre');
  });

  it('takes no name inside a clause, but keeps a heading in capitals', () => {
    const fr = parseExpressions('à la place de\tinstead of\nça suffit\tthat will do\n');
    expect(expressionAt(['victoire', 'à', 'la', 'Place', 'des', 'Victoires'], 3, 'fr', fr)).toBeNull();
    expect(expressionAt(['il', 'vient', 'à', 'la', 'place', 'de', 'Paul'], 3, 'fr', fr)?.text).toBe('à la place de');
    expect(expressionAt(['ÇA', 'SUFFIT'], 1, 'fr', fr)?.text).toBe('ça suffit');
  });

  it('reads a capital in Danish and German as a noun, but the polite "De" as itself', () => {
    const da = parseExpressions('de her\tthese\nved siden af\tnext to\n');
    expect(expressionAt(['Bliver', 'De', 'her'], 2, 'da', da)).toBeNull();
    expect(expressionAt(['hun', 'stod', 'ved', 'Siden', 'af', 'ham'], 3, 'da', da)?.text).toBe('ved siden af');
  });

  it('lets a reflexive verb win over the verb alone with one more word', () => {
    const es = parseExpressions('darse cuenta\tto realise\ndar cuenta de\tto finish off\n');
    expect(expressionAt(['al', 'darse', 'cuenta', 'de', 'su', 'soledad'], 2, 'es', es)?.definition).toBe('to realise');
  });

  it('lets a longer expression found only standing alone keep a shorter one inside it away', () => {
    const nb = parseExpressions('så godt som\t^ as good as\nså som\tsuch as\n');
    expect(expressionAt(['var', 'så', 'godt', 'som', 'ingenting'], 1, 'nb', nb)).toBeNull();
    expect(expressionAt(['så', 'godt', 'som'], 1, 'nb', nb)?.text).toBe('så godt som');
  });
});

describe('verbs with the preposition they take, and reflexive verbs (German, Swedish, Danish)', () => {
  it('finds a German pair written with the verb last, with the verb first too', () => {
    const de = parseExpressions('auf warten\tto wait for\n');
    expect(expressionAt(['man', 'wartet', 'auf', 'mich'], 1, 'de', de, () => ['warten'])?.text).toBe('auf warten');
  });

  it('takes no German preposition with nothing after it to govern: a separable verb\'s part', () => {
    const de = parseExpressions('auf stehen\tto fancy\n');
    expect(expressionAt(['er', 'stand', 'gleich', 'auf', 'und', 'sah'], 1, 'de', de, () => ['stehen'])).toBeNull();
    expect(expressionAt(['er', 'steht', 'auf', 'Musik'], 1, 'de', de, () => ['stehen'])?.text).toBe('auf stehen');
  });

  it('reads a capitalised German word as a noun, not as a form of the verb', () => {
    const de = parseExpressions('an arbeiten\tto work on\n');
    expect(expressionAt(['meine', 'Arbeit', 'an', 'dem', 'Buch'], 1, 'de', de, () => ['arbeiten'])).toBeNull();
  });

  it('reads a preposition as itself, never as a form of a verb', () => {
    const sv = parseExpressions('föra sig\tto behave\n');
    expect(expressionAt(['sade', 'han', 'för', 'sig', 'själv'], 2, 'sv', sv, () => ['för', 'föra'])).toBeNull();
  });
});

describe('grammar-word expressions a treebank marks fixed (15 Dec)', () => {
  const list = (language: string) => parseExpressions(readFileSync(`src/phrases/expressions/expressions-${language}.txt`, 'utf8'));

  it('finds connectives made of grammar words alone, which the list once left out', () => {
    expect(expressionAt(['он', 'ушёл', 'потому', 'что', 'устал'], 2, 'ru', list('ru'))?.definition).toBe('because');
    expect(expressionAt(['no', 'vino', 'ya', 'que', 'llovía'], 2, 'es', list('es'))?.text).toBe('ya que');
    expect(expressionAt(['hun', 'lo', 'som', 'om', 'intet', 'var', 'hændt'], 2, 'da', list('da'))?.text).toBe('som om');
    expect(expressionAt(['речь', 'идёт', 'о', 'деньгах'], 0, 'ru', list('ru'))?.text).toBe('речь идёт о');
    expect(expressionAt(['сорок', 'с', 'лишним', 'лет'], 1, 'ru', list('ru'))?.text).toBe('с лишним');
  });

  it('reads a longer phrase before a shorter one inside it, as novels showed (15 Dec)', () => {
    expect(expressionAt(['ne', 'se', 'souvenait', 'que', 'trop', 'bien'], 4, 'fr', list('fr'))?.definition).toBe('all too well');
    expect(expressionAt(['après', 'tout', 'ce', 'temps'], 0, 'fr', list('fr'))?.definition).toBe('after all this time');
    expect(expressionAt(['vida', 'differente', 'não', 'quer', 'dizer', 'vida', 'peor'], 3, 'pt', list('pt'))?.definition).toBe('does not mean');
    expect(expressionAt(['la', 'meg', 'være', 'i', 'fred'], 0, 'nb', list('nb'))?.definition).toBe('to leave (someone) alone, let (someone) be');
    expect(expressionAt(['men', 'hon', 'ville', 'inte', 'ta', 'i', 'hand', 'på', 'det'], 4, 'sv', list('sv'))?.definition).toBe('to shake hands (on something)');
    expect(expressionAt(['inte', 'servir', 'de', 'nada'], 2, 'pt', list('pt'))?.definition).toBe('to be of no use');
    expect(expressionAt(['ist', 'so', 'etwas', 'wie', 'unsere'], 1, 'de', list('de'))?.definition).toBe('something like, a kind of');
  });
});

describe('a verb before "by" and a verb mood that change what a phrase means (15 Dec)', () => {
  const list = (language: string) => parseExpressions(readFileSync(`src/phrases/expressions/expressions-${language}.txt`, 'utf8'));
  const formsOf = (forms: Record<string, string>) => (word: string) => forms[word] ?? [];

  it('reads a passive with "af"/"av" as "by", for any verb, unless the expression itself means "be … by"', () => {
    const da = formsOf({ brændt: 'brænde', brændte: 'brænde' });
    expect(expressionAt(['huset', 'blev', 'brændt', 'af', 'soldaterne'], 2, 'da', list('da'), da)).toBeNull();
    expect(expressionAt(['han', 'brændte', 'af', 'det', 'hele'], 1, 'da', list('da'), da)?.text).toBe('brænde af');
    const nb = formsOf({ fascinert: 'fascinere' });
    expect(expressionAt(['han', 'ble', 'fascinert', 'av', 'henne'], 2, 'nb', list('nb'), nb)?.text).toBe('fascinere av');
  });

  it('reads Portuguese "e se" as "what if" only where a clause starts', () => {
    expect(expressionAt(['E', 'se', 'chover'], 0, 'pt', list('pt'))?.text).toBe('e se');
    expect(expressionAt(['Kipling', 'conheceu', 'e', 'se', 'apaixonou'], 2, 'pt', list('pt'))?.text).not.toBe('e se');
  });

  it('leaves an Italian phrase whose last word belongs to the words after it', () => {
    const at = (sentence: string, word: string) => expressionAt(sentence.split(' '), sentence.split(' ').indexOf(word), 'it', list('it'))?.text;
    expect(at('spende cento euro in tutto', 'tutto')).toBe('in tutto');
    expect(at('i boliviani in tutto il paese', 'tutto')).toBeUndefined();
    expect(at('prima che facesse lo stesso nel novembre', 'stesso')).toBe('lo stesso');
    expect(at('un concerto lo stesso anno', 'stesso')).toBeUndefined();
    expect(at('poi ci siamo innamorati', 'siamo')).toBeUndefined();
  });

  it('takes a German noun for no verb spelt the same, and "ein Paar" for no "ein paar"', () => {
    const de = formsOf({ kam: 'kommen' });
    const at = (sentence: string, word: string) => expressionAt(sentence.split(' '), sentence.split(' ').indexOf(word), 'de', list('de'), de)?.text;
    expect(at('das Abkommen von Paris gilt', 'Abkommen')).toBeUndefined();
    expect(at('das kulturelle Leben wird von Vereinen geprägt', 'Leben')).toBeUndefined();
    expect(at('sie leben von der Rente', 'leben')).toBe('von leben');
    expect(at('dort stand ein Paar', 'Paar')).toBeUndefined();
    expect(at('dort standen ein paar Leute', 'paar')).toBe('ein paar');
  });

  it('finds a German reflexive phrase with words between its pronoun and the rest', () => {
    const de = formsOf({ macht: 'machen', machte: 'machen' });
    const at = (sentence: string) => expressionAt(sentence.split(' '), 1, 'de', list('de'), de)?.text;
    expect(at('er macht sich über sie lustig')).toBe('sich lustig machen');
    expect(at('sie machte sich große Sorgen')).toBe('sich sorgen machen');
  });

  it('finds a Spanish phrase of more than six words when joined ones are read as two', () => {
    expect(expressionAt('Al fin y al cabo es suyo'.split(' '), 1, 'es', list('es'))?.text).toBe('al fin y al cabo');
  });

  it('leaves a Spanish or Danish phrase that means something else before the next word', () => {
    const at = (language: string, sentence: string, word: string) => expressionAt(sentence.split(' '), sentence.split(' ').indexOf(word), language, list(language))?.text;
    expect(at('es', 'votaron antes del día de las elecciones', 'antes')).not.toBe('antes del día');
    expect(at('es', 'salieron antes del día', 'antes')).toBe('antes del día');
    expect(at('es', 'una sucesión de malas inversiones', 'malas')).toBeUndefined();
    expect(at('da', 'han vil tale ud', 'tale')).toBe('tale ud');
    expect(at('da', 'han vil tale ud på torsdag', 'tale')).toBeUndefined();
  });

  it('reads Portuguese "como se" as "as if" only before the past subjunctive', () => {
    expect(expressionAt(['como', 'se', 'chamam'], 0, 'pt', list('pt'))).toBeNull();
    expect(expressionAt(['como', 'se', 'fosse', 'rei'], 0, 'pt', list('pt'))?.text).toBe('como se');
    expect(expressionAt(['como', 'se', 'ele', 'soubesse'], 0, 'pt', list('pt'))?.text).toBe('como se');
  });

  it('finds phrases missed in held-out novels', () => {
    expect(expressionAt(['han', 'gjorde', 'som', 'om', 'intet', 'var'], 2, 'sv', list('sv'))?.text).toBe('som om');
    expect(expressionAt(['was', 'in', 'aller', 'welt', 'ist', 'das'], 0, 'de', list('de'))?.definition).toBe('what on earth');
    expect(expressionAt(['i', 'grove', 'trekk'], 0, 'nb', list('nb'))?.definition).toBe('in broad outline, roughly');
    // A shorter phrase gives way where its last word begins a longer one: "sett på år och dag" is for ages, not se på.
    expect(expressionAt(['som', 'man', 'inte', 'sett', 'på', 'år', 'och', 'dag'], 3, 'sv', list('sv'), (word) => (word === 'sett' ? ['se'] : []))).toBeNull();
  });
});

describe('Swedish participles and longer verbs (held-out Swedish novel, 15 Dec)', () => {
  const list = (language: string) => parseExpressions(readFileSync(`src/phrases/expressions/expressions-${language}.txt`, 'utf8'));
  const forms = (map: Record<string, string>) => (word: string) => (map[word] ? [map[word]!] : []);

  it('does not read a strong participle before a preposition as the particle verb, which Swedish writes as one word', () => {
    const sv = forms({ slagen: 'slå', slog: 'slå' });
    expect(expressionAt(['han', 'blev', 'slagen', 'på', 'marken'], 2, 'sv', list('sv'), sv)?.text).not.toBe('slå på');
    expect(expressionAt(['han', 'slog', 'på', 'lampan'], 1, 'sv', list('sv'), sv)?.text).toBe('slå på');
  });

  it('does not read a longer verb ending in a form of the expression\'s verb as that verb', () => {
    expect(expressionAt(['han', 'mottogs', 'vid', 'dörren'], 1, 'sv', list('sv'), forms({ mottogs: 'ta' }))).toBeNull();
  });

  it('finds common phrases that were missing', () => {
    expect(expressionAt(['au', 'lieu', 'de', 'partir'], 0, 'fr', list('fr'))?.definition).toBe('instead of');
    expect(expressionAt(['en', 'hel', 'del', 'penge'], 0, 'da', list('da'))?.definition).toBe('quite a lot, a good deal');
    expect(expressionAt(['mit', 'einem', 'mal', 'war', 'er', 'da'], 0, 'de', list('de'))?.definition).toBe('suddenly, all at once');
    expect(expressionAt(['det', 'var', 'som', 'om', 'han', 'sov'], 2, 'nb', list('nb'))?.definition).toBe('as if, as though');
  });
});

describe('common Wiktionary phrases the list build left out (15 Dec)', () => {
  const list = (language: string) => parseExpressions(readFileSync(`src/phrases/expressions/expressions-${language}.txt`, 'utf8'));

  it('finds phrases whose first definition only points elsewhere, or that are tagged old', () => {
    expect(expressionAt(['au', 'lieu', 'de', 'partir'], 0, 'fr', list('fr'))?.definition).toBe('instead of');
    expect(expressionAt(['han', 'kom', 'till', 'och', 'med', 'hit'], 2, 'sv', list('sv'))?.definition).toBe('even');
    expect(expressionAt(['Gott', 'sei', 'Dank', 'kam', 'er'], 0, 'de', list('de'))?.text).toBe('gott sei dank');
  });

  it('finds phrases judges found missed in novels', () => {
    expect(expressionAt(['hon', 'gjorde', 'det', 'för', 'övrigt'], 3, 'sv', list('sv'))?.text).toBe('för övrigt');
    expect(expressionAt(['die', 'Arbeit', 'war', 'in', 'vollem', 'Gange'], 4, 'de', list('de'))?.definition).toBe('in full swing');
  });

  it('reads a headache as one, not as "de tête"', () => {
    expect(expressionAt(['un', 'mal', 'de', 'tête', 'affreux'], 3, 'fr', list('fr'))?.definition).toBe('headache');
  });

  it('keeps a rare sense of a German verb and preposition to where it stands alone', () => {
    expect(expressionAt(['er', 'setzte', 'das', 'Kind', 'auf', 'einen', 'Ast'], 1, 'de', list('de'))).toBeNull();
  });
});

describe('verbs of expressions in any form, English and Ukrainian (25 Dec)', () => {
  const english = parseExpressions('take place\tto happen\ngive up\tto stop trying\nmeet with\tto have a meeting with\nin place\tin position\ntake part in\tto join in\n');
  const text = (words: string[], index: number) => expressionAt(words, index, 'en', english)?.text;

  it('finds an English verb by its irregular or regular form', () => {
    expect(text(['It', 'took', 'place', 'in', 'June'], 2)).toBe('take place');
    expect(text(['It', 'has', 'taken', 'place'], 2)).toBe('take place');
    expect(text(['She', 'gives', 'up'], 1)).toBe('give up');
  });

  it('finds -ing after a preposition, and no noun', async () => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    await loadGrammarLists('en');
    expect(text(['by', 'taking', 'part', 'in', 'it'], 2)).toBe('take part in');
    expect(text(['a', 'warm', 'meeting', 'with', 'him'], 2)).toBeUndefined();
  });

  it('finds a Ukrainian verb by its table of forms', () => {
    const ukrainian = parseExpressions('брати участь\tto take part\nдо кінця\tto the end\n');
    const formOf = (word: string) => ({ брав: ['брати'], від: ['до'] })[word] ?? [word];
    expect(expressionAt(['він', 'брав', 'участь'], 2, 'uk', ukrainian, formOf)?.text).toBe('брати участь');
    expect(expressionAt(['від', 'кінця'], 1, 'uk', ukrainian, formOf)).toBeNull();
  });
});

describe('the lists of phrases (26 Dec)', () => {
  const lists = readdirSync('src/phrases/expressions').map((file) => ({ file, phrases: parseExpressions(readFileSync(`src/phrases/expressions/${file}`, 'utf8')) }));

  it('say what a phrase means, never only that it is another phrase', () => {
    for (const { file, phrases } of lists) {
      const namesAnother = [...phrases].filter(([, definition]) => /^(\^ |~ )*(synonym|eggcorn) of /iu.test(definition)).map(([phrase]) => phrase);
      expect(namesAnother, file).toEqual([]);
    }
  });

  it('take no verb for a reflexive one because of its last letters', () => {
    const italian = parseExpressions('mettersi a\tto start\nmettere a punto\tto perfect\n');
    const formOf = (word: string) => ({ messi: ['mettere'], mise: ['mettere'], messosi: ['mettere'] })[word] ?? [word];
    const at = (sentence: string, word: string) => expressionAt(sentence.split(' '), sentence.split(' ').indexOf(word), 'it', italian, formOf);
    expect(at('gli strumenti messi a punto oggi', 'messi')?.text).toBe('mettere a punto');
    expect(at('poi si mise a ridere', 'mise')?.printed).toBe('si mise a');
    expect(at('messosi a ridere', 'messosi')?.text).toBe('mettersi a');
  });

  it('take only "się" for a Polish "się", which is the same for every person', () => {
    const polish = parseExpressions('dać się\tto be possible\n');
    const formOf = (word: string) => ({ dajcie: ['dać'], da: ['dać'] })[word] ?? [word];
    const at = (sentence: string, word: string) => expressionAt(sentence.split(' '), sentence.split(' ').indexOf(word), 'pl', polish, formOf);
    expect(at('to da się zrobić', 'da')?.text).toBe('dać się');
    expect(at('dajcie mi wody', 'dajcie')).toBeNull();
  });

  it('hold the everyday English phrases in all their forms', () => {
    const english = parseExpressions(readFileSync('src/phrases/expressions/expressions-en.txt', 'utf8'));
    const formOf = (word: string) => ({ took: ['take'], looks: ['look'] })[word] ?? [word];
    const at = (sentence: string, word: string) => expressionAt(sentence.split(' '), sentence.split(' ').indexOf(word), 'en', english, formOf);
    expect(at('she took over the firm', 'over')?.text).toBe('take over');
    expect(at('he looks after his mother', 'after')?.definition).toBe('to take care of');
    expect(at('this is by far the best', 'far')?.text).toBe('by far');
    expect(at('how long does it take to train', 'take')).toBeNull();
  });
});

describe('words that look like a phrase and are not, by the words around them (27 Dec 2026)', () => {
  const at = async (language: string, clause: string, word: number) => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    const { loadExpressions } = await import('../src/phrases/expressions');
    await loadGrammarLists(language);
    return expressionAt(clause.split(' '), word, language, await loadExpressions(language))?.text ?? null;
  };

  it('is another phrase right after some words: "ha ammesso che" is admitted that, not supposing that', async () => {
    expect(await at('it', 'ha ammesso che si trovava', 1)).toBeNull();
    expect(await at('it', 'ammesso che sia vero', 0)).toBe('ammesso che');
    expect(await at('pt', 'foi assim que aconteceu', 1)).toBeNull();
    expect(await at('pt', 'assim que chegou', 0)).toBe('assim que');
    expect(await at('fr', 'un plus grand nombre de pays', 3)).toBeNull();
    expect(await at('fr', 'nombre de pays', 0)).toBe('nombre de');
    expect(await at('pl', 'w tym samym wieku', 1)).not.toBe('tym samym');
    expect(await at('pl', 'W związku z tym zawetowała przyłącze', 0)).toBe('w związku z tym');
    expect(await at('pl', 'broń w związku z tym incydentem', 1)).toBe('w związku z');
    expect(await at('nl', 'na het bekijken van video', 2)).toBeNull();
    expect(await at('tr', 'en az birinin daha iddiaları', 2)).not.toBe('bir daha');
    expect(await at('tr', 'gazının yerini almak', 1)).toBe('yerini almak');
    expect(await at('en', 'he is being held on a charge', 3)).not.toBe('hold on');
    expect(await at('en', 'the decrease in confidence', 2)).not.toBe('in confidence');
    expect(await at('en', 'he told me in confidence', 3)).toBe('in confidence');
    expect(await at('en', 'my hair in a way I could do', 2)).not.toBe('in a way');
    expect(await at('en', 'in a way', 0)).toBe('in a way');
    expect(await at('en', 'he was not one of them', 2)).not.toBe('not one');
    expect(await at('en', 'most of its own residents', 1)).not.toBe('of its own');
    expect(await at('nb', 'jeg er glad for at du kom', 3)).not.toBe('for at');
    expect(await at('nb', 'han gikk for at du skulle komme', 2)).toBe('for at');
    expect(await at('nb', 'av frykt for å bli stemplet', 2)).not.toBe('for å');
    expect(await at('nb', 'noe annet land', 0)).not.toBe('noe annet');
    expect(await at('da', 'katten bliver glad for at se dig', 3)).not.toBe('for at');
    expect(await at('da', 'han rejste for at se dig', 2)).toBe('for at');
    expect(await at('es', 'hasta la próxima semana', 0)).not.toBe('hasta la próxima');
    expect(await at('es', 'hasta la próxima', 0)).toBe('hasta la próxima');
    expect(await at('es', 'algo que no es nada fácil', 2)).not.toBe('no es nada');
    expect(await at('sv', 'risken för att falla', 1)).not.toBe('för att');
    expect(await at('hi', 'वे कहते हैं कि', 1)).not.toBe('कहते हैं');
  });

  it('is "than" only with a comparison earlier in its clause: Portuguese "do que"', async () => {
    expect(await at('pt', 'se vão esquecer do que aconteceu', 3)).toBeNull();
    expect(await at('pt', 'as coisas mais úteis do que os olhos', 4)).toBe('do que');
  });

  it('is found where a small word is longer before a vowel: Italian "in seguito ad un attacco"', async () => {
    expect(await at('it', 'in seguito ad un attacco', 2)).toBe('in seguito a');
    expect(await at('it', 'in seguito alla ferita', 1)).toBe('in seguito a');
  });
});

describe('phrases of a language whose verb stands last, with their verb in any form (27 Dec 2026)', () => {
  const FORMS: Record<string, string[]> = { ederken: ['etmek'], çıkardı: ['çıkmak', 'çıkarmak'], olduğunu: ['olmak'], nedenlerin: ['neden'], देते: ['देना'], की: ['करना'] };
  const at = async (language: string, clause: string, word: number) => {
    const { loadExpressions } = await import('../src/phrases/expressions');
    return expressionAt(clause.split(' '), word, language, await loadExpressions(language), (printed) => FORMS[printed] ?? [printed])?.text ?? null;
  };

  it.each([
    ['tr', 'toplantılar devam ederken', 1, 'devam etmek'],
    ['tr', 'zaman akışını ortaya çıkardı', 2, 'ortaya çıkarmak'],
    ['hi', 'सवालों का जवाब देते हैं', 2, 'जवाब देना'],
    ['hi', 'उसने मेरी मदद की', 2, 'मदद करना'],
  ])('finds a phrase in %s: "%s"', async (language, clause, word, phrase) => expect(await at(language, clause, word)).toBe(phrase));

  it('leaves a noun in another form alone, and Hindi "की" (of) before a noun', async () => {
    expect(await at('tr', 'ekonomik nedenlerin olduğunu', 1)).toBeNull();
    expect(await at('hi', 'इस काम की देखरेख', 1)).toBeNull();
  });
});

describe('phrases read wrongly in news, encyclopedias and novels (28 Dec 2026)', () => {
  const at = async (language: string, clause: string, word: number) => {
    const { loadExpressions } = await import('../src/phrases/expressions');
    return expressionAt(clause.split(' '), word, language, await loadExpressions(language), (printed) => [printed]);
  };

  it.each([
    ['es', 'un golpe de estado', 1, 'golpe de estado'],
    ['es', 'había una vez un cocodrilo', 1, 'había una vez'],
    ['fr', 'aux heures de pointe', 1, 'heures de pointe'],
    ['fr', 'un dîner en tête à tête', 2, 'en tête à tête'],
    ['it', 'un punto di forza', 1, 'punto di forza'],
    ['de', 'Apple steht zur Zeit unter Druck', 3, 'zur zeit'],
    ['de', 'der zur Zeit des Krieges', 2, 'zur zeit des'],
    ['nb', 'med spor av kanel', 1, 'spor av'],
    ['id', 'dalam mata uang rupiah', 1, 'mata uang'],
    ['es', 'en una rueda de prensa', 2, 'rueda de prensa'],
    ['fr', 'dans une bande dessinée', 2, 'bande dessinée'],
    ['it', 'interessi di primo piano', 1, 'di primo piano'],
    ['pt', 'os fins de semana', 1, 'fins de semana'],
    ['tr', 'bir ev kadını', 1, 'ev kadını'],
    ['pl', 'mimo wszystko uważam', 1, 'mimo wszystko'],
    ['ru', 'и тут же вышел', 1, 'тут же'],
    ['uk', 'цього не можна робити', 1, 'не можна'],
    ['hi', 'दिल्ली हवाई अड्डे पर', 1, 'हवाई अड्डे'],
    ['nl', 'hij wist niet eens waar', 2, 'niet eens'],
    ['da', 'svært at trække vejret', 2, 'trække vejret'],
    ['sv', 'det före detta klostret', 1, 'före detta'],
    ['id', 'di rumah sakit jiwa', 1, 'rumah sakit jiwa'],
    ['nb', 'gjør alt for å vinne', 2, 'alt for å'],
    ['da', 'gøre alt for at vinde', 2, 'alt for at'],
    ['ru', 'знал его в лицо', 3, 'в лицо'],
    ['uk', 'у минулому році для', 1, 'у минулому році'],
    ['hi', 'किसी तरह की क्षति', 1, 'किसी तरह की'],
  ])('finds the longer phrase in %s: "%s"', async (language, clause, word, phrase) => expect((await at(language, clause, word))?.text).toBe(phrase));

  it.each([
    ['es', 'las mesitas de noche', 3],
    ['es', 'inferiores al punto de congelación', 2],
    ['fr', 'la deuxième histoire de la série', 2],
    ['fr', 'la ligne de front', 3],
    ['fr', 'au plus haut niveau', 1],
    ['it', 'problemi di cuore', 2],
    ['it', 'un ribasso di mezzo punto', 3],
    ['pt', 'de princípio a fim', 3],
    ['nl', 'in het vervolg hiervan', 2],
    ['sv', 'skåpet stod till vänster', 2],
    ['pl', 'doszło do rzeczy niesłychanej', 2],
    ['nb', 'Hun er nok en av dem', 2],
    ['da', 'et hold af efterforskere', 1],
    ['da', 'han blev fundet på togskinnerne', 2],
    ['da', 'med mindre end en meter', 1],
    ['da', 'for resten af sæsonen', 1],
    ['da', 'manden blev ved ulykken kvæstet', 1],
    ['vi', 'Hai năm nữa là dứt điểm', 2],
  ])('leaves the words alone in %s: "%s"', async (language, clause, word) => {
    const found = await at(language, clause, word);
    expect(['till vänster', undefined]).toContain(found?.text);
  });

  it('gives the commonest meaning first', async () => {
    expect((await at('de', 'das ist zur Zeit nicht möglich', 3))?.definition).toBe('at the moment, at present');
    expect((await at('tr', 'her an gelebilir', 1))?.definition).toMatch(/^at any moment/u);
  });

  it("finds a French phrase before a shortened de or que, and leaves the word after it alone", async () => {
    expect((await at('fr', "en train d'écrire", 1))?.text).toBe('en train');
    expect(await at('fr', "en train d'écrire", 2)).toBeNull();
    expect((await at('fr', "à cause d'une erreur", 1))?.definition).toMatch(/^because of/u);
    expect((await at('fr', 'à cause de moi', 1))?.text).toBe('à cause de');
    expect(await at('fr', 'malgré le long travail', 2)).toBeNull();
    expect(await at('fr', 'au lieu dit Le Temple', 1)).toBeNull();
  });
});

describe('phrases that everyday sentences do not mean (29 Dec 2026)', () => {
  const FORMS: Record<string, string[]> = { satt: ['sätta', 'sette', 'sitta', 'sitte'], hört: ['hören'], hou: ['houden'], 'j\'ai': ['avoir'] };
  const at = async (language: string, clause: string, word: number) => {
    const { loadGrammarLists } = await import('../src/text/grammar-lists');
    const { loadExpressions } = await import('../src/phrases/expressions');
    await loadGrammarLists(language);
    return expressionAt(clause.split(' '), word, language, await loadExpressions(language), (printed) => FORMS[printed.toLowerCase()] ?? [printed])?.text ?? null;
  };

  it.each([
    ['sv', 'han satt på mattan', 1, 'sätta på'],
    ['nb', 'de satt i sofaen', 1, 'sette i'],
    ['de', 'sie hört auf zu lachen', 1, 'auf hören'],
    ['nl', 'wat ben je aan het doen', 5, 'het doen'],
    ['nl', 'hou je van sport', 0, 'zich houden'],
    ['da', 'jeg ved at du kommer', 1, 'ved at'],
    ['pt', 'ainda bem que veio', 1, 'bem que'],
    ['pt', 'uma dor de cabeça', 2, 'de cabeça'],
    ['fr', 'il chante aussi bien que lui', 3, 'bien que'],
    ['nb', 'helse betyr alt for meg', 2, 'alt for'],
    ['fi', 'siirtyä asiasta toiseen', 1, 'asiasta toiseen'],
  ])('%s: "%s" is not the phrase', async (language, clause, word, phrase) => expect(await at(language, clause, word)).not.toBe(phrase));

  it.each([
    ['sv', 'han har satt på radion', 2, 'sätta på'],
    ['de', 'sie hört auf ihn', 1, 'auf hören'],
    ['da', 'han lærte det ved at læse', 3, 'ved at'],
    ['fr', 'bien que tu sois là', 0, 'bien que'],
    ['fi', 'asiasta toiseen', 0, 'asiasta toiseen'],
  ])('%s: "%s" is the phrase', async (language, clause, word, phrase) => expect(await at(language, clause, word)).toBe(phrase));
});
