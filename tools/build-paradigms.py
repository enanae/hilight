#!/usr/bin/env python3
"""
Builds the labelled form tables of Other forms (story VT15) and of Practice's Choose step (stories CH3, CH8): per
dictionary word, its forms in the cells of the table learners know from grammar books, from Wiktionary's own tables
through the Wiktextract export (kaikki.org), into public/forms/paradigms.<language>.txt.gz.

    curl -s https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl | python3 tools/build-paradigms.py es

The languages: es, fr, it, pt, de, nl, sv, da, nb, en, ru, pl, fi, hi, ko, ja, tr and ar (see LANGS below).

The format (read by src/forms/paradigms.ts):
    #hilight-paradigms 1 <language>
    @<kind> <cell> <cell> ...          the cells of each kind of table, in order
    <word>\t<kind>\t<form> <form> ...   one form per cell; "-" for none, "=" for the word itself, else the number of
                                         letters kept from the word followed by the rest ("4go" from tener is "tengo");
                                         a noun may add \t<gender>: m, f, n, c (common), mf, or mn
A cell may hold several spellings separated by "/", the most used first ("4a/4en" from seng is senga, then sengen):
Norwegian Bokmål's file is built that way, from Norsk ordbank (tools/build-paradigms-ordbank.py). This tool keeps the
first spelling of a cell with two. Forms with a space or a hyphen are left out, and so are forms Wiktionary marks
as rare, dated, archaic, dialectal or nonstandard. Nothing is made up: a cell Wiktionary does not fill stays empty,
apart from an adjective that is the same for both genders, whose feminine singular is the word itself.

Spellings are written as the app's word keys write them (src/text/word-key.ts): lower case, apart from German, whose
nouns keep their capital (Haus); Russian and Ukrainian without their stress marks.

Korean (ko): verbs and adjectives take the forms of the first table on their page (the forms without the honorific
-시-, which a second table holds), each cell by its speech level and sentence type. Korean nouns do not change; they
take particles, which Wiktionary does not list per noun. A noun's row holds the noun with its common particles, each
picked by the one rule every grammar gives: after a final consonant 은, 이, 을, 과, 으로 (but 로 after ㄹ), else 는,
가, 를, 와, 로. Pronouns take them too (이것은), with the joined subject forms 내가, 네가, 제가, 누가.
"""
import gzip, json, re, sys, unicodedata

# Forms with any of these tags are never taken: not the standard form a reader meets in a modern book.
SKIP_ALWAYS = {'vos-form', 'negative', 'combined-form', 'obsolete', 'archaic', 'dated', 'rare', 'nonstandard', 'misspelling',
               'alternative', 'dialectal', 'poetic', 'Middle', 'Urdu', 'Flanders', 'colloquial', 'romanization', 'canonical',
               'table-tags', 'inflection-template', 'class', 'multiword-construction'}
# Tags that are a reading of the table, not part of the form: taken off before matching.
DROP_TAGS = {'error-unrecognized-form'}
# Letters that only a pronunciation writes (an IPA line slipped into a table: French "paʁl").
IPA_ONLY = set('ʁʀəɛɔʃʒŋɑɲʎɥɡˈˌːɪʊʏɐɨɾʂʐɕʑ')


class Cell:
    """One cell of a table: its name, the tags its form must carry (None: the word itself; a list: the first set
    that finds a form), tags it must not carry, and which of the forms that fit to take (Polish tables lose the
    person of the first and second person, so their order tells them apart)."""

    def __init__(self, name, need, skip=(), nth=0):
        self.name = name
        self.needs = None if need is None else ([set(n) for n in need] if isinstance(need, list) else [set(need)])
        self.skip = set(skip)
        self.nth = nth

    def find(self, word, forms, prefer=None):
        if self.needs is None: return word
        for need in self.needs:
            found = [f for f, t in forms if need <= t and not (t & self.skip)]
            if prefer: found = [f for f in found if f.endswith(prefer)] + [f for f in found if not f.endswith(prefer)]
            if len(found) > self.nth: return found[self.nth]
        return None


def word_cell(name):
    return Cell(name, None)


PERSONS = [('1s', {'first-person', 'singular'}), ('2s', {'second-person', 'singular'}), ('3s', {'third-person', 'singular'}),
           ('1p', {'first-person', 'plural'}), ('2p', {'second-person', 'plural'}), ('3p', {'third-person', 'plural'})]


def tense(cell, tags, skip=(), persons=PERSONS):
    return [Cell(f'{cell}.{p}', tags | ptags, skip) for p, ptags in persons]


def grid(prefix, rows, columns, tags=frozenset(), skip=()):
    """Cells named <prefix>.<row>.<column>, each needing its row's and its column's tags."""
    return [Cell(f'{prefix}.{r}.{c}', set(tags) | rt | ct, skip) for r, rt in rows for c, ct in columns]


# ---- Spanish, French, Italian, Portuguese ---------------------------------------------------------------------------

ROMANCE_NOUN = [word_cell('sg'), Cell('pl', {'plural'}, {'feminine'}), Cell('f.sg', {'feminine'}, {'plural', 'diminutive', 'augmentative'}),
                Cell('f.pl', {'feminine', 'plural'})]
ROMANCE_ADJ = [word_cell('m.sg'), Cell('f.sg', {'feminine'}, {'plural', 'superlative', 'comparative', 'diminutive'}),
               Cell('m.pl', [{'masculine', 'plural'}, {'plural'}], {'feminine'}), Cell('f.pl', {'feminine', 'plural'})]

ES = {
    'verb': tense('ind.pres', {'indicative', 'present'}) + tense('ind.pret', {'indicative', 'preterite'}) +
            tense('ind.impf', {'indicative', 'imperfect'}) + tense('ind.fut', {'indicative', 'future'}) +
            tense('ind.cond', {'conditional'}) + tense('sub.pres', {'subjunctive', 'present'}) +
            tense('sub.impf', {'subjunctive', 'imperfect'}, {'imperfect-se'}) +
            [Cell('imp.2s', {'imperative', 'second-person', 'singular'}, {'formal'}), Cell('imp.3s', {'imperative', 'third-person', 'singular'}),
             Cell('imp.1p', {'imperative', 'first-person', 'plural'}), Cell('imp.2p', {'imperative', 'second-person', 'plural'}, {'formal'}),
             Cell('imp.3p', {'imperative', 'third-person', 'plural'}),
             Cell('inf', {'infinitive'}), Cell('ger', {'gerund'}), Cell('part', {'participle', 'past'}, {'feminine', 'plural'})],
    'noun': [word_cell('sg'), Cell('pl', {'plural'}, {'feminine'}), Cell('f.sg', {'feminine'}, {'plural', 'diminutive', 'augmentative'}), Cell('f.pl', {'feminine', 'plural'})],
    'adj': [word_cell('m.sg'), Cell('f.sg', {'feminine'}, {'plural', 'superlative', 'comparative', 'diminutive'}), Cell('m.pl', {'masculine', 'plural'}), Cell('f.pl', {'feminine', 'plural'})],
}

FR = {
    'verb': tense('ind.pres', {'indicative', 'present'}) + tense('ind.impf', {'indicative', 'imperfect'}) +
            tense('ind.past', {'indicative', 'historic', 'past'}) + tense('ind.fut', {'indicative', 'future'}) +
            tense('ind.cond', {'conditional'}) + tense('sub.pres', {'subjunctive', 'present'}) + tense('sub.impf', {'subjunctive', 'imperfect'}) +
            [Cell('imp.2s', {'imperative', 'second-person', 'singular'}), Cell('imp.1p', {'imperative', 'first-person', 'plural'}),
             Cell('imp.2p', {'imperative', 'second-person', 'plural'}),
             Cell('inf', {'infinitive'}), Cell('ger', {'participle', 'present'}), Cell('part', {'participle', 'past'}, {'feminine', 'plural'})],
    'noun': ROMANCE_NOUN,
    'adj': ROMANCE_ADJ,
}

IT = {
    'verb': tense('ind.pres', {'indicative', 'present'}) + tense('ind.impf', {'indicative', 'imperfect'}) +
            tense('ind.past', {'indicative', 'historic', 'past'}) + tense('ind.fut', {'indicative', 'future'}) +
            tense('ind.cond', {'conditional'}) + tense('sub.pres', {'subjunctive', 'present'}) + tense('sub.impf', {'subjunctive', 'imperfect'}) +
            [Cell('imp.2s', {'imperative', 'second-person', 'singular'}, {'third-person'}), Cell('imp.3s', {'imperative', 'third-person', 'singular'}),
             Cell('imp.1p', {'imperative', 'first-person', 'plural'}), Cell('imp.2p', {'imperative', 'second-person', 'plural'}, {'third-person'}),
             Cell('imp.3p', {'imperative', 'third-person', 'plural'}),
             Cell('inf', {'infinitive'}), Cell('ger', {'gerund'}), Cell('part', {'participle', 'past'}, {'feminine', 'plural'})],
    'noun': ROMANCE_NOUN,
    'adj': ROMANCE_ADJ,
}

PT = {
    'verb': tense('ind.pres', {'indicative', 'present'}) + tense('ind.pret', {'indicative', 'preterite'}) +
            tense('ind.impf', {'indicative', 'imperfect'}) + tense('ind.plup', {'indicative', 'pluperfect'}) +
            tense('ind.fut', {'indicative', 'future'}) + tense('ind.cond', {'conditional'}) +
            tense('sub.pres', {'subjunctive', 'present'}) + tense('sub.impf', {'subjunctive', 'imperfect'}) + tense('sub.fut', {'subjunctive', 'future'}) +
            [Cell('imp.2s', {'imperative', 'second-person', 'singular'}, {'negative'}), Cell('imp.3s', {'imperative', 'third-person', 'singular'}),
             Cell('imp.1p', {'imperative', 'first-person', 'plural'}), Cell('imp.2p', {'imperative', 'second-person', 'plural'}),
             Cell('imp.3p', {'imperative', 'third-person', 'plural'}),
             Cell('inf', {'impersonal', 'infinitive'}), Cell('ger', {'gerund'}), Cell('part', {'participle', 'past'}, {'feminine', 'plural'})],
    'noun': ROMANCE_NOUN,
    'adj': ROMANCE_ADJ,
}

# ---- German, Dutch, Swedish, Danish, English ------------------------------------------------------------------------

DE_CASES = [('nom', {'nominative'}), ('acc', {'accusative'}), ('dat', {'dative'}), ('gen', {'genitive'})]
DE_GENDERS = [('m', {'masculine', 'singular'}), ('f', {'feminine', 'singular'}), ('n', {'neuter', 'singular'}), ('pl', {'plural'})]
DE = {
    'verb': tense('ind.pres', {'indicative', 'present'}) + tense('ind.pret', {'indicative', 'preterite'}) +
            tense('sub1', {'subjunctive-i'}) + tense('sub2', {'subjunctive-ii'}) +
            [Cell('imp.2s', {'imperative', 'second-person', 'singular'}), Cell('imp.2p', {'imperative', 'second-person', 'plural'}),
             Cell('inf', {'infinitive'}), Cell('part1', {'participle', 'present'}), Cell('part2', {'participle', 'past'})],
    'noun': [Cell(f'{c}.{n}', ct | nt) for c, ct in DE_CASES for n, nt in [('sg', {'singular'}), ('pl', {'plural'})]],
    'adj': [word_cell('pred'), Cell('comp', {'comparative'}, {'nominative', 'genitive', 'dative', 'accusative'}),
            Cell('sup', {'superlative'}, {'nominative', 'genitive', 'dative', 'accusative'})] +
           grid('strong', DE_CASES, DE_GENDERS, {'strong'}, {'comparative', 'superlative'}) +
           grid('weak', DE_CASES, DE_GENDERS, {'weak'}, {'comparative', 'superlative'}) +
           grid('mixed', DE_CASES, DE_GENDERS, {'mixed'}, {'comparative', 'superlative', 'negative'}),
}

NL_SKIP = {'subjunctive', 'formal', 'main-clause'}
NL = {
    'verb': [Cell('inf', {'infinitive'}, {'gerund'}),
             Cell('pres.1s', {'first-person', 'present', 'singular'}, NL_SKIP), Cell('pres.2s', {'second-person', 'present', 'singular'}, NL_SKIP),
             Cell('pres.3s', {'third-person', 'present', 'singular'}, NL_SKIP), Cell('pres.pl', {'plural', 'present'}, NL_SKIP | {'imperative'}),
             Cell('past.sg', {'first-person', 'past', 'singular'}, NL_SKIP), Cell('past.pl', {'past', 'plural'}, NL_SKIP | {'participle'}),
             Cell('imp', {'imperative', 'singular'}, NL_SKIP), Cell('part.pres', {'participle', 'present'}), Cell('part.past', {'participle', 'past'}, NL_SKIP)],
    'noun': [word_cell('sg'), Cell('pl', {'plural'}, {'diminutive'}), Cell('dim', {'diminutive'}, {'plural'})],
    'adj': [word_cell('base'), Cell('infl', {'definite', 'positive'}), Cell('part', {'partitive', 'positive'}),
            Cell('comp', {'comparative'}, {'definite', 'partitive', 'indefinite', 'adverbial'}), Cell('sup', {'superlative'}, {'definite', 'partitive', 'indefinite', 'adverbial'})],
}

SV = {
    'verb': [Cell('inf', {'active', 'infinitive'}), Cell('pres', {'active', 'indicative', 'present'}, {'plural'}), Cell('past', {'active', 'indicative', 'past'}, {'plural'}),
             Cell('sup', {'active', 'supine'}), Cell('imp', {'active', 'imperative'}, {'plural'}),
             Cell('pass.inf', {'passive', 'infinitive'}), Cell('pass.pres', {'passive', 'indicative', 'present'}, {'plural'}),
             Cell('pass.past', {'passive', 'indicative', 'past'}, {'plural'}), Cell('pass.sup', {'passive', 'supine'}),
             Cell('part.pres', {'participle', 'present'}), Cell('part.past', {'participle', 'past'}, {'present', 'neuter', 'plural', 'definite'})],
    'noun': [word_cell('indef.sg'), Cell('def.sg', {'definite', 'nominative', 'singular'}), Cell('indef.pl', {'indefinite', 'nominative', 'plural'}),
             Cell('def.pl', {'definite', 'nominative', 'plural'})],
    'adj': [word_cell('base'), Cell('neut', {'indefinite', 'neuter', 'singular', 'positive'}), Cell('pl', {'indefinite', 'plural', 'positive'}, {'masculine'}),
            Cell('def', {'definite', 'positive'}, {'masculine'}), Cell('comp', {'comparative'}, {'neuter', 'plural', 'definite', 'masculine'}),
            Cell('sup', {'superlative'}, {'neuter', 'plural', 'definite', 'masculine'}), Cell('sup.def', {'definite', 'superlative'}, {'masculine'})],
}

DA = {
    'verb': [Cell('inf', {'active', 'infinitive'}), Cell('pres', {'active', 'present'}), Cell('past', {'active', 'past'}),
             Cell('imp', {'active', 'imperative'}), Cell('part.past', [{'participle', 'past'}, {'perfect'}], {'present'}), Cell('part.pres', {'participle', 'present'}),
             Cell('pass.inf', {'passive', 'infinitive'}), Cell('pass.pres', {'passive', 'present'}), Cell('pass.past', {'passive', 'past'})],
    'noun': [word_cell('indef.sg'), Cell('def.sg', {'definite', 'singular'}, {'genitive'}), Cell('indef.pl', {'indefinite', 'plural'}, {'genitive'}),
             Cell('def.pl', {'definite', 'plural'}, {'genitive'})],
    'adj': [word_cell('base'), Cell('neut', {'neuter'}, {'comparative', 'superlative'}), Cell('def', {'attributive', 'plural'}, {'comparative', 'superlative'}),
            Cell('comp', {'comparative'}), Cell('sup', {'superlative'}, {'attributive'}), Cell('sup.def', {'attributive', 'superlative'})],
}

# Norwegian Bokmål: Wiktionary lists each of a cell's spellings (kasta / kastet, boka / boken); the cell takes the first,
# apart from the past, past participle and definite plural, where the spelling most Bokmål books print comes first (kastet,
# husene: NB_PREFER).
NB = {
    'verb': [word_cell('inf'), Cell('pres', {'present'}, {'participle', 'passive'}), Cell('past', {'past'}, {'participle', 'passive'}),
             Cell('perf', [{'supine'}, {'participle', 'past'}], {'definite', 'plural'}), Cell('imp', {'imperative'}, {'present'}),
             Cell('pass', {'passive'}, {'past'}), Cell('part.pres', {'participle', 'present'}, {'past'})],
    'noun': [word_cell('indef.sg'), Cell('def.sg', {'definite', 'singular'}), Cell('indef.pl', {'indefinite', 'plural'}),
             Cell('def.pl', {'definite', 'plural'})],
    'adj': [word_cell('base'), Cell('neut', {'neuter'}, {'comparative', 'superlative', 'definite'}),
            Cell('def', {'definite', 'singular'}, {'comparative', 'superlative'}), Cell('pl', {'plural'}, {'comparative', 'superlative'}),
            Cell('comp', {'comparative'}), Cell('sup', {'superlative'}, {'definite'}), Cell('sup.def', {'definite', 'superlative'})],
}
NB_PREFER = {'past': 'et', 'perf': 'et', 'def.pl': 'ene'}

EN = {
    'verb': [word_cell('inf'), Cell('3s', {'present', 'singular', 'third-person'}), Cell('ing', {'participle', 'present'}),
             Cell('past', {'past'}, {'participle'}), Cell('part', {'participle', 'past'})],
    'noun': [word_cell('sg'), Cell('pl', {'plural'})],
    'adj': [word_cell('base'), Cell('comp', {'comparative'}), Cell('sup', {'superlative'})],
}

# ---- Russian, Ukrainian, Polish -------------------------------------------------------------------------------------------------

RU_CASES = [('nom', {'nominative'}), ('gen', {'genitive'}), ('dat', {'dative'}), ('acc', {'accusative'}), ('ins', {'instrumental'}), ('prep', {'prepositional'})]
RU = {
    'verb': [Cell('inf', {'infinitive'})] + tense('pres', {'present'}) + tense('fut', {'future'}) +
            [Cell('past.m', {'masculine', 'past', 'singular'}), Cell('past.f', {'feminine', 'past', 'singular'}), Cell('past.n', {'neuter', 'past', 'singular'}),
             Cell('past.pl', {'past', 'plural'}), Cell('imp.sg', {'imperative', 'singular'}), Cell('imp.pl', {'imperative', 'plural'}),
             Cell('part.act.pres', {'active', 'participle', 'present'}), Cell('part.act.past', {'active', 'participle', 'past'}),
             Cell('part.pass.pres', {'passive', 'participle', 'present'}), Cell('part.pass.past', {'passive', 'participle', 'past'}),
             Cell('adv.pres', {'adverbial', 'participle', 'present'}), Cell('adv.past', {'adverbial', 'participle', 'past'})],
    'noun': [Cell(f'{c}.{n}', ct | nt, {'partitive', 'locative'}) for c, ct in RU_CASES for n, nt in [('sg', {'singular'}), ('pl', {'plural'})]],
    'adj': [Cell(f'{c}.{g}', ct | gt, skip) for c, ct in RU_CASES for g, gt, skip in
            [('m', {'masculine'}, {'animate', 'short-form'}), ('n', {'neuter'}, {'short-form'}), ('f', {'feminine'}, {'short-form'}), ('pl', {'plural'}, {'animate', 'short-form'})]] +
           [Cell('acc.m.anim', {'accusative', 'animate', 'masculine'}), Cell('acc.pl.anim', {'accusative', 'animate', 'plural'})] +
           [Cell(f'short.{g}', {'short-form'} | gt) for g, gt in [('m', {'masculine'}), ('n', {'neuter'}), ('f', {'feminine'}), ('pl', {'plural'})]] +
           [Cell('comp', {'comparative'})],
}

UK_CASES = RU_CASES[:5] + [('loc', {'locative'}), ('voc', {'vocative'})]
UK = {
    'verb': [Cell('inf', {'infinitive'})] + tense('pres', {'present'}) + tense('fut', {'future'}) +
            [Cell('past.m', {'masculine', 'past', 'singular'}), Cell('past.f', {'feminine', 'past', 'singular'}), Cell('past.n', {'neuter', 'past', 'singular'}),
             Cell('past.pl', {'past', 'plural'}), Cell('imp.2s', {'imperative', 'second-person', 'singular'}),
             Cell('imp.1p', {'imperative', 'first-person', 'plural'}), Cell('imp.2p', {'imperative', 'second-person', 'plural'}),
             Cell('part.act', {'active', 'past'}), Cell('part.pass', {'passive', 'past'}),
             Cell('adv.pres', {'adverbial', 'present'}), Cell('adv.past', {'adverbial', 'past'})],
    'noun': [Cell(f'{c}.{n}', ct | nt) for c, ct in UK_CASES for n, nt in [('sg', {'singular'}), ('pl', {'plural'})]],
    'adj': [Cell(f'{c}.{g}', ct | gt, skip) for c, ct in UK_CASES[:6] for g, gt, skip in
            [('m', {'masculine'}, {'animate'}), ('n', {'neuter'}, set()), ('f', {'feminine'}, set()), ('pl', {'plural'}, {'animate'})]] +
           [Cell('acc.m.anim', {'accusative', 'animate', 'masculine'}), Cell('acc.pl.anim', {'accusative', 'animate', 'plural'})] +
           [Cell('comp', {'comparative'}), Cell('sup', {'superlative'})],
}

PL_CASES = RU_CASES[:4] + [('ins', {'instrumental'}), ('loc', {'locative'}), ('voc', {'vocative'})]
PL_SKIP = {'impersonal'}
PL_CASE_TAGS = {'genitive', 'dative', 'accusative', 'instrumental', 'locative', 'vocative', 'comparative', 'superlative'}


def pl_present(cell, tag):
    """Polish tables lose the person of the first and second person: in each number, the first form is the first person."""
    return [Cell(f'{cell}.1s', {tag, 'singular'}, PL_SKIP | {'third-person'}, 0), Cell(f'{cell}.2s', {tag, 'singular'}, PL_SKIP | {'third-person'}, 1),
            Cell(f'{cell}.3s', {tag, 'singular', 'third-person'}, PL_SKIP), Cell(f'{cell}.1p', {tag, 'plural'}, PL_SKIP | {'third-person'}, 0),
            Cell(f'{cell}.2p', {tag, 'plural'}, PL_SKIP | {'third-person'}, 1), Cell(f'{cell}.3p', {tag, 'plural', 'third-person'}, PL_SKIP)]


def pl_past():
    cells = []
    for g, gt in [('m', {'masculine', 'singular'}), ('f', {'feminine', 'singular'}), ('n', {'neuter', 'singular'}), ('v', {'virile', 'plural'}), ('nv', {'nonvirile', 'plural'})]:
        for i, p in enumerate(('1', '2')):
            cells.append(Cell(f'past.{p}{g}', {'past'} | gt, {'third-person', 'future', 'conditional', 'impersonal'}, i))
        cells.append(Cell(f'past.3{g}', {'past', 'third-person'} | gt, {'future', 'conditional'}))
    return cells


PL = {
    'verb': [Cell('inf', {'infinitive'})] + pl_present('pres', 'present') + pl_present('fut', 'future') + pl_past() +
            [Cell('imp.2s', {'imperative', 'singular'}, {'first-person', 'third-person'}), Cell('imp.1p', {'imperative', 'plural'}, {'third-person'}, 0),
             Cell('imp.2p', {'imperative', 'plural'}, {'third-person'}, 1),
             Cell('part.act', {'active', 'adjectival', 'participle'}), Cell('part.pass', {'passive', 'adjectival', 'participle'}),
             Cell('adv.pres', {'contemporary', 'participle'}), Cell('adv.past', {'anterior', 'participle'}),
             Cell('noun', {'noun-from-verb'})],
    'noun': [Cell(f'{c}.{n}', ct | nt) for c, ct in PL_CASES for n, nt in [('sg', {'singular'}), ('pl', {'plural'})]],
    # The nominative row of a Polish adjective's table carries no case: it is the forms with none.
    'adj': [Cell(f'{c}.{g}', [ct | gt] + ([gt] if c == 'nom' else []), skip | (PL_CASE_TAGS if c == 'nom' else set())) for c, ct in PL_CASES[:6] for g, gt, skip in
            [('m', {'masculine', 'singular'}, {'animate'}), ('f', {'feminine', 'singular'}, set()), ('n', {'neuter', 'singular'}, set()),
             ('v', {'virile', 'plural'}, set()), ('nv', {'plural'}, {'virile'})]] +
           [Cell('acc.m.anim', {'accusative', 'animate', 'masculine', 'singular'}), Cell('comp', {'comparative'}), Cell('sup', {'superlative'})],
}

# ---- Hindi -----------------------------------------------------------------------------------------------------------

HI_MF = [('m.sg', {'masculine', 'singular'}), ('m.pl', {'masculine', 'plural'}), ('f.sg', {'feminine', 'singular'}), ('f.pl', {'feminine', 'plural'})]
HI_NOT_PLAIN = {'subjunctive', 'imperative', 'habitual', 'perfective', 'progressive', 'continuous', 'counterfactual', 'presumptive'}
HI = {
    'verb': [Cell('inf', {'infinitive'}, {'oblique', 'feminine', 'plural'}), Cell('inf.obl', {'infinitive', 'oblique'}), Cell('stem', {'stem'}),
             Cell('conj', {'conjunctive'})] +
            [Cell(f'hab.{g}', {'habitual'} | gt, {'oblique', 'adjectival', 'counterfactual'}) for g, gt in HI_MF] +
            [Cell(f'perf.{g}', {'perfective'} | gt, {'oblique', 'adjectival', 'counterfactual', 'agentive'}) for g, gt in HI_MF] +
            [Cell(f'fut.{p}.{g}', {'future', 'indicative'} | pt | gt, sk) for p, pt, sk in
             [('1s', {'first-person', 'singular'}, set()), ('3s', {'third-person', 'singular'}, set()), ('2p', {'second-person', 'plural'}, {'formal'}),
              ('3p', {'third-person', 'plural'}, {'formal'})] for g, gt in [('m', {'masculine'}), ('f', {'feminine'})]] +
            [Cell('sub.1s', {'subjunctive', 'first-person', 'singular'}), Cell('sub.3s', {'subjunctive', 'third-person', 'singular'}),
             Cell('sub.2p', {'subjunctive', 'second-person', 'plural'}, {'formal'}), Cell('sub.3p', {'subjunctive', 'third-person', 'plural'})] +
            [Cell('imp.intimate', {'imperative', 'present', 'second-person', 'singular'}), Cell('imp.familiar', {'imperative', 'present', 'second-person', 'plural'}, {'formal'}),
             Cell('imp.polite', {'imperative', 'present', 'formal'})] +
            # होना alone has a present and a past of its own (है, था): the words a Hindi book uses most (9 Dec).
            [Cell(f'pres.{p}', {'indicative', 'present'} | pt, HI_NOT_PLAIN | sk) for p, pt, sk in
             [('1s', {'first-person', 'singular'}, set()), ('3s', {'third-person', 'singular'}, set()), ('2p', {'second-person', 'plural'}, {'formal', 'third-person'}),
              ('3p', {'third-person', 'plural'}, set())]] +
            [Cell(f'past.{g}', {'imperfect', 'indicative'} | gt, HI_NOT_PLAIN | {'formal'}) for g, gt in HI_MF],
    'noun': [Cell(f'{c}.{n}', ct | nt) for c, ct in [('dir', {'direct'}), ('obl', {'oblique'}), ('voc', {'vocative'})] for n, nt in [('sg', {'singular'}), ('pl', {'plural'})]],
    'adj': [Cell(f'{c}.{g}', ct | gt) for c, ct in [('dir', {'direct'}), ('obl', {'oblique'})] for g, gt in HI_MF],
}

# Hindi pronouns (9 Dec): Wiktionary's pronoun table ("l-self") gives each case once for one, once for more than one
# (वह: उस, उसने, उसका, उसे, उसमें...). The "-से" form is read by its ending: the export does not know its tag.
# The genitive changes as an adjective does (मेरा, मेरे, मेरी): those forms are the pronoun's, not a word of their
# own, so मेरी is a form of मैं only, and the genitive's own pages (मेरा, उसका) make no table.
HI_PRON_CASES = ['dir', 'obl', 'erg', 'gen', 'gen.e', 'gen.i', 'dat', 'dat.ko', 'se', 'in', 'on']
HI_PRON = [Cell(f'{c}.{n}', None) for c in HI_PRON_CASES for n in ('sg', 'pl')]
HI_PRON_TAGS = {'direct': 'dir', 'indirect': 'obl', 'ergative': 'erg', 'genitive': 'gen', 'inessive': 'in', 'adessive': 'on'}
# सो's table is the old correlative (तिस, तिन), which today's books do not write.
HI_NOT_PRONOUNS = {'सो'}
HI_NOT_TODAY = {'archaic', 'obsolete', 'dated', 'rare', 'dialectal', 'poetic', 'form-of', 'alt-of'}


def hi_pronoun(d, norm):
    """A Hindi pronoun page's cells (HI_PRON order), or None when the page has no table or is not today's word (सो)."""
    forms = d.get('forms', [])
    if not any(f.get('form') == 'l-self' for f in forms): return None
    senses = d.get('senses', [])
    if not senses or all(set(x.get('tags') or []) & HI_NOT_TODAY or x.get('form_of') or x.get('alt_of') for x in senses): return None
    word = norm(d['word'])
    found = {}
    for f in forms:
        tags = set(f.get('tags') or [])
        form = norm(f.get('form') or '')
        if not form or not usable(form) or tags & {'romanization', 'Urdu', 'table-tags', 'inflection-template'}: continue
        number = 'pl' if 'plural' in tags else 'sg'
        case = next((HI_PRON_TAGS[t] for t in tags if t in HI_PRON_TAGS), None)
        if 'dative' in tags: case = 'dat.ko' if form.endswith('को') else 'dat'
        if 'error-unrecognized-form' in tags and form.endswith('से'): case = 'se'
        if case is None: continue
        # Two forms "on": पे and पर, the second the one books write.
        if case == 'on' and form.endswith('पर'): found[(case, number)] = form
        else: found.setdefault((case, number), form)
    if found.get(('dir', 'sg')) != word: return None  # a form's page (तुमने) repeats its word's table
    for number in ('sg', 'pl'):
        gen = found.get(('gen', number))
        if gen and gen.endswith('ा'):
            found[('gen.e', number)], found[('gen.i', number)] = gen[:-1] + 'े', gen[:-1] + 'ी'
    cells = [found.get((c, n)) for c in HI_PRON_CASES for n in ('sg', 'pl')]
    return cells if sum(1 for c in cells if c) >= 4 else None


# ---- Finnish ---------------------------------------------------------------------------------------------------------

# The instructive, abessive and comitative are left out: rare in books, and they make the file twice as large.
FI_CASES = [('nom', {'nominative'}), ('gen', {'genitive'}), ('part', {'partitive'}), ('ine', {'inessive'}), ('ela', {'elative'}),
            ('ill', {'illative'}), ('ade', {'adessive'}), ('abl', {'ablative'}), ('all', {'allative'}), ('ess', {'essive'}),
            ('tra', {'translative'})]
FI_NOUN = [Cell(f'{c}.{n}', ct | nt, {'possessive', 'first-person', 'second-person', 'third-person', 'accusative'}) for c, ct in FI_CASES for n, nt in [('sg', {'singular'}), ('pl', {'plural'})]]
FI_PERSON_SKIP = {'negative', 'connegative', 'passive', 'perfect', 'pluperfect'}
FI = {
    'verb': tense('pres', {'indicative', 'present'}, FI_PERSON_SKIP) + tense('past', {'indicative', 'past'}, FI_PERSON_SKIP) +
            tense('cond', {'conditional', 'present'}, FI_PERSON_SKIP) +
            [Cell('pres.pass', {'indicative', 'present', 'passive'}, {'connegative', 'negative', 'perfect'}),
             Cell('past.pass', {'indicative', 'past', 'passive'}, {'connegative', 'negative', 'pluperfect'}),
             Cell('imp.2s', {'imperative', 'second-person', 'singular'}, FI_PERSON_SKIP), Cell('imp.2p', {'imperative', 'second-person', 'plural'}, FI_PERSON_SKIP),
             Cell('inf1', {'infinitive', 'infinitive-i'}, {'long'}),
             # The export reads the past participles' row wrongly (tagged as a long first infinitive): active first, then passive.
             Cell('part.pres', {'participle', 'present', 'active'}), Cell('part.past', {'infinitive-i-long', 'past'}, (), 0),
             Cell('part.pass.pres', {'participle', 'present', 'passive'}), Cell('part.pass.past', {'infinitive-i-long', 'past'}, (), 1)],
    'noun': FI_NOUN,
    'adj': FI_NOUN,
}

# ---- Korean ----------------------------------------------------------------------------------------------------------


def ko_levels(cell, tags):
    """The four speech levels of a Korean sentence type: plain (한다), casual (해), polite (해요), formal polite (합니다)."""
    return [Cell(f'{cell}.plain', {'formal'} | tags, {'polite'}), Cell(f'{cell}.casual', {'informal'} | tags, {'polite'}),
            Cell(f'{cell}.polite', {'informal', 'polite'} | tags), Cell(f'{cell}.formal', {'formal', 'polite'} | tags)]


KO_PARTICLES = [('topic', '은', '는'), ('subject', '이', '가'), ('object', '을', '를'), ('of', '의', '의'), ('at', '에', '에'),
                ('in', '에서', '에서'), ('toward', '으로', '로'), ('with', '과', '와'), ('also', '도', '도'), ('only', '만', '만'),
                ('to', '에게', '에게')]

KO = {
    'verb': [word_cell('dict')] + ko_levels('st.now', {'indicative', 'non-past'}) + ko_levels('st.past', {'indicative', 'past'}) +
            ko_levels('st.will', {'assertive'}) + ko_levels('q.now', {'interrogative', 'non-past'}) + ko_levels('q.past', {'interrogative', 'past'}) +
            ko_levels('cmd', {'imperative'}) + ko_levels('lets', {'hortative'}) +
            [Cell('and', {'conjunctive'}), Cell('so', {'causative', 'informal'}, {'polite'}), Cell('because', {'causative', 'formal', 'polite'}),
             Cell('but', {'contrastive', 'formal'}), Cell('while', {'contrastive', 'informal'}, {'polite'}), Cell('if', {'conditional', 'formal'}),
             Cell('must', {'conditional', 'informal'}), Cell('to', {'motive-form'}),
             Cell('mod.now', {'determiner', 'present'}), Cell('mod.past', {'determiner', 'past'}), Cell('mod.will', {'determiner', 'future'}),
             Cell('noun', {'noun-from-verb', 'informal'}, {'past'})],
    'noun': [word_cell(cell) for cell, *_ in KO_PARTICLES],
}


def ko_final(word):
    """The final consonant of a Hangul word's last syllable: 0 for none, 8 for ㄹ; -1 when it does not end in Hangul."""
    code = ord(word[-1]) - 0xAC00
    return code % 28 if 0 <= code < 11172 else -1


def ko_noun(word):
    final = ko_final(word)
    if final < 0: return None
    return [word + (after_vowel if final == 0 or (cell == 'toward' and final == 8) else after_consonant) for cell, after_consonant, after_vowel in KO_PARTICLES]


# Pronouns whose subject form is joined, not built by the rule: 나 + 가 is 내가, 누구 + 가 is 누가.
KO_SUBJECTS = {'나': '내가', '너': '네가', '저': '제가', '누구': '누가'}
# Pages listed as pronouns that already hold a particle (그게 is 그것이, 뭘 is 뭐를) or are no pronoun at all.
KO_NOT_PRONOUNS = {'그게', '이게', '저게', '뭘', '걜', '누가', '드라이아이스', '야생'}


def ko_variant(d):
    """A Korean page that is only another word's form: 난 (topic-marked form of 나), 거 (contraction of 그것), a dialect's."""
    return all('alt-of' in (x.get('tags') or []) or re.search(r'\b(?:form|allomorph|contraction) of\b', ' '.join(x.get('glosses') or []))
               for x in d.get('senses', []))


def ko_pronoun(word):
    """A Korean pronoun takes the noun's particles (이것은, 그것을), with the joined subject forms of KO_SUBJECTS."""
    cells = ko_noun(word)
    if cells and word in KO_SUBJECTS: cells[[cell for cell, *_ in KO_PARTICLES].index('subject')] = KO_SUBJECTS[word]
    return cells


def first_table(forms):
    """A Korean page's first table of forms: those before the second table begins (the honorific forms)."""
    kept, tables = [], 0
    for f in forms:
        if 'inflection-template' in f.get('tags', []):
            tables += 1
            if tables > 1: break
            continue
        kept.append(f)
    return kept



# ---- Japanese (9 Dec) ---------------------------------------------------------------------------------------------------
# Japanese verbs and adjectives change by rules that every grammar gives, set by the word's class, which Wiktionary's
# head line names: godan (type 1), ichidan (type 2), する and 来る, and i-adjectives. The tables are made by those
# rules; a word whose made forms are missing from the forms its page lists is left out, as a check on the rules.
# Na-adjectives take the copula (綺麗だ, 綺麗でした), which the tables don't show.

JA_TENSES = ['now', 'not', 'past', 'past.not']
JA = {
    'verb': [word_cell(f'{level}.{tense}') for level in ('plain', 'polite') for tense in JA_TENSES] +
            [word_cell(name) for name in ('te', 'te.not', 'want', 'lets', 'lets.polite', 'cmd', 'if', 'when', 'can', 'passive', 'causative')],
    'adj': [word_cell(f'{level}.{tense}') for level in ('plain', 'polite') for tense in JA_TENSES] +
           [word_cell(name) for name in ('te', 'if', 'when', 'adverb', 'noun')],
}

# A godan verb's last kana: its a, i, e and o rows, and its te and past endings.
JA_GODAN = {'う': ('わ', 'い', 'え', 'お', 'って', 'った'), 'く': ('か', 'き', 'け', 'こ', 'いて', 'いた'), 'ぐ': ('が', 'ぎ', 'げ', 'ご', 'いで', 'いだ'),
            'す': ('さ', 'し', 'せ', 'そ', 'して', 'した'), 'つ': ('た', 'ち', 'て', 'と', 'って', 'った'), 'ぬ': ('な', 'に', 'ね', 'の', 'んで', 'んだ'),
            'ぶ': ('ば', 'び', 'べ', 'ぼ', 'んで', 'んだ'), 'む': ('ま', 'み', 'め', 'も', 'んで', 'んだ'), 'る': ('ら', 'り', 'れ', 'ろ', 'って', 'った')}


def ja_godan(word, special=False):
    stem, last = word[:-1], word[-1]
    if last not in JA_GODAN: return None
    a, i, e, o, te, ta = JA_GODAN[last]
    if special and last == 'く': te, ta = 'って', 'った'      # 行く: 行って
    if special and last == 'う': te, ta = 'うて', 'うた'      # 問う: 問うて
    cmd = e
    if special and last == 'る': i, cmd = 'い', 'い'         # いらっしゃる: いらっしゃいます, いらっしゃい
    nai = 'ない' if word in ('ある', '有る', '在る') else stem + a + 'ない'
    return ja_verb(nai, stem + i, stem + te, stem + ta, stem + o + 'う', stem + cmd, stem + e + 'ば', stem + e + 'る', stem + a + 'れる', stem + a + 'せる', word)


def ja_verb(nai, masu, te, ta, lets, cmd, ba, can, passive, causative, word):
    """The cells of JA['verb'] from a verb's few stems: its negative, its -masu stem, its te and past forms."""
    nai_stem = nai[:-1]
    return [word, nai, ta, nai_stem + 'かった', masu + 'ます', masu + 'ません', masu + 'ました', masu + 'ませんでした',
            te, nai + 'で', masu + 'たい', lets, masu + 'ましょう', cmd, ba, ta + 'ら', can, passive, causative]


def ja_ichidan(word):
    stem = word[:-1]
    return ja_verb(stem + 'ない', stem, stem + 'て', stem + 'た', stem + 'よう', stem + 'ろ', stem + 'れば', stem + 'られる', stem + 'られる', stem + 'させる', word)


def ja_suru(front):
    return ja_verb(front + 'しない', front + 'し', front + 'して', front + 'した', front + 'しよう', front + 'しろ', front + 'すれば', front + 'できる',
                   front + 'される', front + 'させる', front + 'する')


def ja_kuru(word):
    if word.endswith('くる'):
        f = word[:-2]
        return ja_verb(f + 'こない', f + 'き', f + 'きて', f + 'きた', f + 'こよう', f + 'こい', f + 'くれば', f + 'こられる', f + 'こられる', f + 'こさせる', word)
    f = word[:-1]  # 来る: the kanji stays, read こ or き
    return ja_verb(f + 'ない', f, f + 'て', f + 'た', f + 'よう', f + 'い', f + 'れば', f + 'られる', f + 'られる', f + 'させる', word)


def ja_adjective(word, stem):
    """An i-adjective's cells; `stem` is what takes its endings (高 for 高い, よ for いい)."""
    return [word, stem + 'くない', stem + 'かった', stem + 'くなかった', word + 'です', stem + 'くないです', stem + 'かったです', stem + 'くなかったです',
            stem + 'くて', stem + 'ければ', stem + 'かったら', stem + 'く', stem + 'さ']


def ja_cells(d):
    """A Japanese page's word and kind and the cells made by its class, or None."""
    word = d.get('word', '')
    for t in d.get('head_templates', []):
        name, args = t.get('name'), t.get('args', {})
        kind = args.get('type')
        if name == 'ja-verb-suru': return word + 'する', 'verb', ja_suru(word)
        if name == 'ja-verb' and kind == '1': return word, 'verb', ja_godan(word)
        if name == 'ja-verb' and kind == '1s': return word, 'verb', ja_godan(word, special=True)
        if name == 'ja-verb' and kind == '2' and word.endswith('る'): return word, 'verb', ja_ichidan(word)
        if name == 'ja-verb' and kind == 'suru' and word.endswith('する'): return word, 'verb', ja_suru(word[:-2])
        if name == 'ja-verb' and kind == 'kuru' and (word.endswith('来る') or word.endswith('くる')): return word, 'verb', ja_kuru(word)
        if name == 'ja-adj' and args.get('infl') == 'i' and word.endswith('い'): return word, 'adj', ja_adjective(word, word[:-1])
        if name == 'ja-adj' and args.get('infl') == 'is' and word.endswith('いい'): return word, 'adj', ja_adjective(word, word[:-2] + 'よ')
    return None


def ja_listed(d):
    """The forms a Japanese page lists, to check the made ones against."""
    return {f['form'] for f in d.get('forms', []) if f.get('form')}


def ja_checked(d, cells):
    """Whether the made negative and past are among those the page lists, where it lists any."""
    for i, tag in ((1, 'negative'), (2, 'past')):
        listed = {f['form'] for f in d.get('forms', []) if f.get('form') and tag in (f.get('tags') or [])}
        if listed and cells[i] not in listed: return False
    return True


def build_japanese(lines):
    entries, readings, clash = {}, {}, set()
    pages = {}       # a page's word -> its pages with a table (the class to make other spellings by)
    redirects = {}   # a spelling Wiktionary sends to another page (広い to ひろい, 出来る to できる)
    for line in lines:
        try: d = json.loads(line)
        except ValueError: continue
        if d.get('pos') == 'soft-redirect' and d.get('word') and d.get('redirects'):
            redirects.setdefault(d['word'], d['redirects'])
            continue
        if d.get('pos') not in ('verb', 'adj') or not d.get('word') or ' ' in d['word']: continue
        made = ja_cells(d)
        if not made or not made[2] or any(c is None for c in made[2]): continue
        word, kind, cells = made
        if not ja_checked(d, cells) or (word, kind) in entries: continue
        entries[(word, kind)] = cells
        pages.setdefault(d['word'], []).append(d)
        # The kana spelling (かえる for 帰る) finds the table too, unless two words of different classes share it.
        reading = next((t.get('args', {}).get('1') for t in d.get('head_templates', []) if t.get('args', {}).get('1')), None)
        if reading and re.fullmatch(r'[぀-ゟ]+', reading) and reading != word:
            made_kana = ja_cells({**d, 'word': reading}) if kind == 'adj' or not word.endswith('する') else None
            if made_kana and made_kana[2] and all(made_kana[2]):
                key = (made_kana[0], kind)
                if key in readings and readings[key] != made_kana[2]: clash.add(key)
                readings.setdefault(key, made_kana[2])
    for key, cells in readings.items():
        if key not in clash and key not in entries: entries[key] = cells
    # A spelling that sends to the page with the table (most kanji spellings do) takes the same class: its first
    # page that makes a table for it.
    for word, targets in redirects.items():
        for target in targets:
            made = [ja_cells({**d, 'word': word}) for d in pages.get(target, [])]
            made = [m for m in made if m and m[2] and all(m[2]) and (m[0], m[1]) not in entries]
            if made:
                for spelled, kind, cells in made: entries.setdefault((spelled, kind), cells)
                break
    return entries


# ---- Turkish (9 Dec) ----------------------------------------------------------------------------------------------------
# Turkish nouns: six cases in both numbers, the noun with each person's possessive (evim, evin, evi…), and the third
# person's possessive in each case (evini, evine…), the forms a story meets most. Verbs: Wiktionary's conjugation
# table names its persons out of step (gelirim is tagged third person), so its cells are read by place: each tense
# is a block of 24 (the tense, then with -miş, -di and -se) or 18 forms, a person a form, in the same order on every
# page, and a block is taken only where its first form carries the tense's own tag.

TR_CASES = [('nom', 'nominative'), ('acc', 'accusative'), ('dat', 'dative'), ('loc', 'locative'), ('abl', 'ablative'), ('gen', 'genitive')]
TR_PERSONS = ['1s', '2s', '3s', '1p', '2p', '3p']
TR_PERSON_TAGS = dict(PERSONS)
TR_NOUN = ([Cell(f'{c}.{n}', {tag, num}, {'possessive'}) for c, tag in TR_CASES for n, num in (('sg', 'singular'), ('pl', 'plural'))] +
           [Cell(f'poss.{p}', {'possessive', 'possessed-single', 'nominative'} | TR_PERSON_TAGS[p]) for p in TR_PERSONS] +
           [Cell(f'poss3.{c}', {'possessive', 'possessed-single', 'third-person', 'singular', tag}) for c, tag in TR_CASES[1:]])
# The tenses: name, the tag its block's first form carries, and where its block starts in the table.
TR_TENSES = [('aor', 'aorist', 0), ('pres', 'continuative', 24), ('inf', 'inferential', 48), ('fut', 'future', 72),
             ('nec', 'necessitative', 120), ('past', 'past', 144), ('cond', 'conditional', 162), ('opt', 'optative', 180)]
TR_NEGATIVE = ['aor', 'pres', 'past', 'fut']
TR = {
    'verb': [word_cell('inf')] + [word_cell(f'{t}.{p}') for t, _, _ in TR_TENSES for p in TR_PERSONS] +
            [word_cell(f'neg.{t}.{p}') for t in TR_NEGATIVE for p in TR_PERSONS],
    'noun': TR_NOUN,
}


def tr_tables(forms):
    """A Turkish verb page's conjugation tables (positive, then negative), each a list of (form, tags) in order."""
    tables, current = [], None
    for f in forms:
        tags = f.get('tags') or []
        if 'inflection-template' in tags:
            current = []
            tables.append(current)
        elif current is not None and 'table-tags' not in tags:
            current.append((f.get('form', ''), set(tags)))
    return tables


def tr_verb(word, d):
    tables = tr_tables(d.get('forms', []))
    if len(tables) < 2: return None
    cells = {'inf': word}
    for sign, table in (('', tables[0]), ('neg.', tables[1])):
        for name, tag, start in TR_TENSES:
            if sign and name not in TR_NEGATIVE: continue
            block = table[start:start + 6]
            if len(block) < 6 or tag not in block[0][1] or any(not f or f == '-' or ' ' in f for f, _ in block): continue
            for person, (form, _) in zip(TR_PERSONS, block): cells[f'{sign}{name}.{person}'] = form
    if 'past.3s' not in cells or 'pres.3s' not in cells: return None
    return [cells.get(cell.name) for cell in TR['verb']]

# ---- Arabic (17 Dec) ----------------------------------------------------------------------------------------------------
# Arabic verbs: the past, the present, the present after أن/لن (subjunctive) and after لم (jussive), each in the 13
# persons grammar books list, the commands, and the participles, verbal noun and passive. Nouns: one, two and more
# than two, each without and with ال ("the"), in the pausal form books print (no case ending); the subject forms of
# two and more than two are added where they are spelled differently (كتابان, معلمون). Adjectives: masculine and
# feminine in the three numbers, the comparative (أكبر), and the subject forms of two and of men. The forms keep their vowel marks, so the table shows how
# a word is said; the app finds a form without them (src/forms/paradigms.ts reads Arabic keys without the marks).

AR_PERSONS = [('1s', {'first-person', 'singular'}), ('2ms', {'second-person', 'masculine', 'singular'}),
              ('2fs', {'second-person', 'feminine', 'singular'}), ('3ms', {'third-person', 'masculine', 'singular'}),
              ('3fs', {'third-person', 'feminine', 'singular'}), ('2d', {'second-person', 'dual'}),
              ('3md', {'third-person', 'masculine', 'dual'}), ('3fd', {'third-person', 'feminine', 'dual'}),
              ('1p', {'first-person', 'plural'}), ('2mp', {'second-person', 'masculine', 'plural'}),
              ('2fp', {'second-person', 'feminine', 'plural'}), ('3mp', {'third-person', 'masculine', 'plural'}),
              ('3fp', {'third-person', 'feminine', 'plural'})]
AR_COMMANDS = [p for p in AR_PERSONS if p[0] in ('2ms', '2fs', '2d', '2mp', '2fp')]
AR_VERB = ([Cell(f'past.{p}', {'active', 'past', 'indicative'} | t) for p, t in AR_PERSONS] +
           [Cell(f'pres.{p}', {'active', 'non-past', 'indicative'} | t) for p, t in AR_PERSONS] +
           [Cell(f'subj.{p}', {'active', 'subjunctive'} | t) for p, t in AR_PERSONS] +
           [Cell(f'juss.{p}', {'active', 'jussive'} | t) for p, t in AR_PERSONS] +
           [Cell(f'imp.{p}', {'active', 'imperative'} | t) for p, t in AR_COMMANDS] +
           [Cell('part.act', {'active', 'participle'}), Cell('part.pass', {'passive', 'participle'}), Cell('vn', {'noun-from-verb'}),
            Cell('pass.past', {'passive', 'past', 'indicative', 'third-person', 'masculine', 'singular'}),
            Cell('pass.pres', {'passive', 'non-past', 'indicative', 'third-person', 'masculine', 'singular'})])
AR_NUMBERS = [('sg', {'singular'}, {'dual'}), ('du', {'dual'}, set()), ('pl', {'plural'}, set())]
AR_NOUN = ([Cell(f'{n}.{d}', {'informal', dt} | nt, skip | {'construct'}) for n, nt, skip in AR_NUMBERS
            for d, dt in (('indef', 'indefinite'), ('def', 'definite'))] +
           [Cell(f'{n}.nom', {'nominative', 'indefinite'} | nt, {'construct'}) for n, nt, _ in AR_NUMBERS[1:]])
AR_ADJ = ([Cell(f'{n}.{g}', {'informal', 'indefinite', gt} | nt, skip | {'construct'}) for n, nt, skip in AR_NUMBERS
           for g, gt in (('m', 'masculine'), ('f', 'feminine'))] + [Cell('elative', {'elative'})] +
          # The subject forms of two and of men, spelled otherwise (مَشْغُولَانِ, مَشْغُولَتَانِ, مَشْغُولُونَ; Ane, 18 Dec 2026).
          [Cell(f'{n}.{g}.nom', {'nominative', 'indefinite', gt} | nt, {'construct'}) for n, nt, g, gt in
           (('du', {'dual'}, 'm', 'masculine'), ('du', {'dual'}, 'f', 'feminine'), ('pl', {'plural'}, 'm', 'masculine'))])
AR = {'verb': AR_VERB, 'noun': AR_NOUN, 'adj': AR_ADJ}
AR_PAST_3MS = [cell.name for cell in AR_VERB].index('past.3ms')
AR_LETTERS = re.compile('^[\u0621-\u064a\u064b-\u0652\u0670\u0671\u0640]+$')
AR_MARKS = re.compile('[\u064b-\u0652\u0670\u0640]')


def ar_key(text):
    """An Arabic word as the app keys it: without its vowel marks, superscript alef and tatweel (src/text/word-key.ts)."""
    return AR_MARKS.sub('', unicodedata.normalize('NFC', text))


def ar_cells(kind, forms):
    """A word's cells, the subject forms of two and more than two only where they are spelled differently."""
    cells = [cell.find(None, forms) for cell in AR[kind]]
    pairs = {'noun': [('du.nom', 'du.indef'), ('pl.nom', 'pl.indef')],
             'adj': [('du.m.nom', 'du.m'), ('du.f.nom', 'du.f'), ('pl.m.nom', 'pl.m')]}.get(kind, [])
    names = [cell.name for cell in AR[kind]]
    for subject, other in pairs:
        i, informal = names.index(subject), cells[names.index(other)]
        if cells[i] and informal and ar_key(cells[i]) == ar_key(informal): cells[i] = None
    return cells

def ar_adj_from_head(cells, canonical, forms):
    """An adjective whose page has no declension table, only its head line (نَائِم, feminine نَائِمَة, plural نَائِمُون):
    its singulars and sound plurals from the head line, and its two, which is always regular, made from them."""
    names = [cell.name for cell in AR_ADJ]
    cells = list(cells)
    if not canonical or not AR_LETTERS.match(canonical) or any(cells[names.index(n)] for n in ('du.m', 'du.f')): return cells
    head = {frozenset(t): f for f, t in reversed(forms)}
    feminine = head.get(frozenset({'feminine'}))
    plural_m = head.get(frozenset({'masculine', 'plural'}))
    plural_f = head.get(frozenset({'feminine', 'plural'}))
    put = lambda name, form: cells.__setitem__(names.index(name), cells[names.index(name)] or form)
    put('sg.m', canonical)
    stem_m = canonical.rstrip('\u064b-\u0652')
    put('du.m', stem_m + '\u064e\u064a\u0652\u0646')            # ـَيْن
    put('du.m.nom', stem_m + '\u064e\u0627\u0646\u0650')        # ـَانِ
    if feminine and feminine.endswith('\u0629'):
        put('sg.f', feminine)
        stem_f = feminine[:-1] + '\u062a'                          # ة → ت before an ending
        put('du.f', stem_f + '\u064e\u064a\u0652\u0646')
        put('du.f.nom', stem_f + '\u064e\u0627\u0646\u0650')
    if plural_m and plural_m.endswith('\u064f\u0648\u0646'):    # ـُون, the subject form; the other is ـِين
        put('pl.m.nom', plural_m + '\u064e')
        put('pl.m', plural_m[:-3] + '\u0650\u064a\u0646')
    if plural_f: put('pl.f', plural_f)
    return cells

# ---- Languages -------------------------------------------------------------------------------------------------------

# ---- Personal pronouns (9 Dec) -----------------------------------------------------------------------------------------
# The most common words a book inflects are its pronouns (Swedish han, honom, hans; German er, ihn, ihm), and a reader
# meeting "honom" wants to see it is a form of han. Wiktionary's pronoun pages carry the table of every person, so
# each person's forms become one table, named by its subject form. A page that lists only its own forms (Finnish
# hän, English he: him, his) becomes the table of the page's word.

# What tells two persons' rows apart in a page's table.
PERSON_TAGS = {'first-person', 'second-person', 'third-person', 'singular', 'plural', 'masculine', 'feminine', 'neuter',
               'common-gender', 'gender-neutral', 'virile', 'nonvirile'}
# Never a row of its own: forms that are not the plain personal pronoun.
PRONOUN_SKIP = {'reflexive', 'neologism', 'informal', 'unstressed', 'enclitic', 'proclitic', 'clitic', 'emphatic', 'predicative',
                'formal', 'error-unrecognized-form', 'archaic', 'dialectal', 'colloquial', 'pronunciation-spelling', 'romanization'}
SUBJECT = [{'nominative'}, {'subjective'}]
OBJECT = [{'oblique'}, {'objective'}, {'accusative'}]
POSSESSIVE = [{'possessive', 'possessed-common'}, {'possessive'}, {'genitive'}]
SUBJECT_OBJECT_POSSESSIVE = [Cell('subj', SUBJECT), Cell('obj', OBJECT, {'possessive'}), Cell('poss', POSSESSIVE)]
SLAVIC_CASES = [('nom', 'nominative'), ('gen', 'genitive'), ('dat', 'dative'), ('acc', 'accusative'), ('ins', 'instrumental')]
RU_PRONOUN = [Cell(c, {t}, {'possessive'}) for c, t in SLAVIC_CASES] + [Cell('prep', [{'prepositional'}, {'locative'}], {'possessive'})]
PL_PRONOUN = [Cell(c, {t}, {'possessive'}) for c, t in SLAVIC_CASES + [('loc', 'locative')]]
PRONOUNS = {
    'sv': SUBJECT_OBJECT_POSSESSIVE, 'da': SUBJECT_OBJECT_POSSESSIVE, 'nb': SUBJECT_OBJECT_POSSESSIVE,
    # English is left out: its export's pronoun pages give tables for we and she but none for I or he.
    'nl': SUBJECT_OBJECT_POSSESSIVE,
    'de': [Cell(c, {t}, {'possessive'}) for c, t in [('nom', 'nominative'), ('acc', 'accusative'), ('dat', 'dative'), ('gen', 'genitive')]],
    'ru': RU_PRONOUN, 'uk': PL_PRONOUN, 'pl': PL_PRONOUN,
}


# Senses that are not the plain personal pronoun of a modern book (Russian онъ, pre-1918; German sier, a neologism).
NOT_PERSONAL = {'alt-of', 'form-of', 'obsolete', 'archaic', 'dated', 'rare', 'nonstandard', 'neologism', 'dialectal',
                'idiomatic', 'demonstrative', 'possessive', 'humorous'}
PERSONAL_GLOSS = re.compile(r"^(I|me|you|he|him|she|her|it|we|us|they|them)\b")


def is_personal(d):
    """A personal pronoun's page: Wiktionary files it as one, tags its forms "personal", or glosses it "he", "she"...
    Other pronouns are left out (German dieser, der): their rows are genders, which would make "dem" a form of two words."""
    senses = d.get('senses', [])
    if all(set(x.get('tags') or []) & NOT_PERSONAL or x.get('form_of') or x.get('alt_of')
           or re.search(r'possessive|demonstrative|spelling of', ' '.join(x.get('glosses', []))) for x in senses):
        return False
    listed = [c for x in senses for c in x.get('categories', [])] + d.get('categories', [])
    names = {c.get('name', '') if isinstance(c, dict) else c for c in listed}
    if f"{d.get('lang', '')} personal pronouns" in names: return True
    if any('personal' in (f.get('tags') or []) for f in d.get('forms', [])): return True
    glosses = [g for x in d.get('senses', []) for g in x.get('glosses', [])]
    return bool(glosses) and PERSONAL_GLOSS.match(glosses[0]) is not None


# ---- Articles (9 Dec) ------------------------------------------------------------------------------------------------
# The commonest words of all: Spanish la, los, las are forms of el, German dem and des forms of der. One table per
# article page, named by the page's word: gender and number in Romance languages, gender and case in German.
ARTICLES = {
    'es': ROMANCE_ADJ, 'fr': ROMANCE_ADJ, 'it': ROMANCE_ADJ, 'pt': ROMANCE_ADJ,
    'de': grid('art', DE_CASES, DE_GENDERS),
}
# The articles are a closed set, and each grammar names them by one word: only those pages make a table. Wiktionary
# also has pages for la, gli, lo, des... that list their own odd forms, which would make la a form of three words.
ARTICLE_WORDS = {'es': {'el', 'un'}, 'fr': {'le', 'un'}, 'it': {'il', 'uno'}, 'pt': {'o', 'um'}, 'de': {'der', 'ein'}}


def article_cells(code, d, norm):
    """An article page's table, or None when the page has none (Italian un, a shortened uno)."""
    cells = ARTICLES.get(code)
    word = norm(d['word'])
    if not cells or word not in ARTICLE_WORDS[code]: return None
    forms = []
    for f in d.get('forms', []):
        tags = set(f.get('tags') or [])
        form = norm(f.get('form') or '')
        if form and usable(form) and not tags & SKIP_ALWAYS and not tags & PRONOUN_SKIP: forms.append((form, tags))
    found = [cell.find(word, forms) for cell in cells]
    if code == 'fr':
        # French has one plural for both genders (les, des): Wiktionary tags it with both, or with neither.
        names = [cell.name for cell in cells]
        m, f = names.index('m.pl'), names.index('f.pl')
        found[m] = found[m] or found[f]
        found[f] = found[f] or found[m]
    return found if sum(1 for c, cell in zip(found, cells) if c is not None and cell.needs is not None) >= 2 else None


def script(text):
    """The script of a word's first letter, as Unicode names it (LATIN, CYRILLIC)."""
    return unicodedata.name(text[0], '').split(' ')[0]


def fits(cell, tags):
    return any(need <= tags for need in cell.needs) and not (tags & cell.skip)


ROMANCE = {'es', 'fr', 'it', 'pt'}
# Finnish pronouns that are not personal but are among a book's commonest words (sen, sitä, jonka, mitä): this, that,
# who, which, all. Their plurals (ne, nämä, jotka) are rows of the same table.
FI_PRONOUNS = {'se', 'tämä', 'tuo', 'joka', 'mikä', 'kuka', 'kumpi', 'jokin', 'joku', 'kukaan', 'mikään', 'kaikki', 'itse'}
# Bokmål's pages give no table for jeg, du, han, vi, de (9 Dec): these few rows are the grammar books' own.
NB_PRONOUNS = {'jeg': ['jeg', 'meg', 'min'], 'du': ['du', 'deg', 'din'], 'han': ['han', 'ham', 'hans'],
               'vi': ['vi', 'oss', 'vår'], 'de': ['de', 'dem', 'deres']}


def pronoun_rows(code, d, norm):
    """A pronoun page's tables: (subject form, cells) for each person its table holds, else for the page's own word.
    A form belongs to a person when its person tags hold the person's (Russian его, "masculine neuter", is the genitive of
    он and of оно); persons whose tags are alike (Russian я and мы, both "first-person") pair up in page order.
    Finnish takes the noun's cells (its pronouns decline as nouns do), for the page's own word."""
    cells = FI_NOUN if code == 'fi' else PRONOUNS.get(code)
    word = norm(d['word'])
    if not cells or not (is_personal(d) or (code == 'fi' and word in FI_PRONOUNS)): return []
    forms = []
    for f in d.get('forms', []):
        tags = set(f.get('tags') or [])
        form = norm(f.get('form') or '')
        if not form or not usable(form) or tags & SKIP_ALWAYS or tags & PRONOUN_SKIP: continue
        # A table's transliteration line (Russian "menja") is not tagged as one: a form in another script is left out.
        if script(form) != script(word): continue
        # Russian spellings from before 1918 (онъ, онѣ) are not a modern book's.
        if code == 'ru' and (re.search('[ѣіѳѵ]', form) or form.endswith('ъ')): continue
        forms.append((form, tags, frozenset(tags & PERSON_TAGS) if code != 'fi' else frozenset()))
    if code == 'fi':
        found = [cell.find(word, [(f, t) for f, t, _ in forms]) for cell in cells]
        if found[0] is None: found[0] = word
        return [(word, found)] if sum(1 for c in found if c is not None) >= 2 else []
    subjects = [(f, p) for f, t, p in forms if p and fits(cells[0], t)]
    named = {p for _, p in subjects}
    if not subjects:
        # A page that names another subject form (Danish dem: de) is a form's page; the subject's page has the table.
        if any(fits(cells[0], t) and f != word for f, t, _ in forms): return []
        found = [word] + [cell.find(word, [(f, t) for f, t, _ in forms]) for cell in cells[1:]]
        return [(word, found)] if sum(1 for c in found if c is not None) >= 2 else []
    rows = []
    for i, (subject, person) in enumerate(subjects):
        alike = [s for s in subjects[:i] if s[1] == person]
        nth = len(alike)
        found = [subject]
        for cell in cells[1:]:
            same = [f for f, t, p in forms if p == person and fits(cell, t)]
            # A form of a wider person (его: masculine and neuter) is his only where no person is named by its tags exactly.
            wider = [f for f, t, p in forms if p > person and p not in named and fits(cell, t)]
            twins = sum(1 for s in subjects if s[1] == person)
            # Twins pair up only when each has one form: with a second spelling in the list (мной, мною) the order no longer
            # tells whose is whose, and an empty cell is better than a wrong one.
            if twins == 1 and same: found.append(same[0])
            elif twins > 1 and len(same) == twins: found.append(same[nth])
            elif wider: found.append(wider[0])
            else: found.append(None)
        if sum(1 for c in found if c is not None) >= 2: rows.append((subject, found))
    return rows


class Lang:
    """A language's tables, and how many cells a verb must fill to be kept (a page with only its head line is not a table)."""

    def __init__(self, kinds, min_verb=12, keep_case=False, strip_marks='', gender=None, stress_marked=False, min_senses=1, prefer=None):
        self.kinds = kinds
        self.prefer = prefer or {}
        self.min_senses = min_senses
        self.stress_marked = stress_marked
        self.min_verb = min_verb
        self.keep_case = keep_case
        self.strip = re.compile(f'[{strip_marks}]') if strip_marks else None
        self.gender = gender


def romance_gender(d):
    """m, f or mf from the noun's head template ({{es-noun|m}}, {{es-noun|mfbysense}}); None when it gives none."""
    for h in d.get('head_templates', []):
        g = ((h.get('args') or {}).get('1') or '').split('-')[0].split(',')[0]
        if g.startswith('mf'): return 'mf'
        if g in ('m', 'f'): return g
    return None


SENSE_GENDERS = {'masculine': 'm', 'feminine': 'f', 'neuter': 'n', 'common': 'c', 'common-gender': 'c'}


def first_gender(d):
    """The gender a noun's head line gives first ("värme c or n"); None when the line gives none."""
    word = re.escape(d['word'])
    for h in d.get('head_templates', []):
        m = re.match(rf'{word}\s+(m|f|n|c)\b', h.get('expansion') or '')
        if m: return m.group(1)
    return None


def gender_from(d, head_codes, joined=None):
    """A noun's gender: from its senses' tags where they give one, else from the head template's first argument
    (m, f, n, c; Polish m-in, German m,(e)s), else from the head line ("кни́га • (kníga) f inan")."""
    found = set()
    for s in d.get('senses', []):
        found |= {SENSE_GENDERS[t] for t in s.get('tags', []) if t in SENSE_GENDERS}
    # Some Swedish, Danish and Dutch nouns are both (en värme, ett värme), and were all given the neuter one. It stays
    # where the head line gives it first (blod n or c); the others get none, as every noun of two genders (24 Dec 2026).
    if {'c', 'n'} <= found:
        if first_gender(d) != 'n': return None
        found = {'n'}
    if not found:
        for h in d.get('head_templates', []):
            args = h.get('args') or {}
            for key in ('g', '1'):
                code = re.split(r'[-,]', args.get(key) or '')[0]
                if code in head_codes: found |= set(head_codes[code])
            if found: break
            m = re.search(r'\)\s+(m|f|n|c)(?:\s+(?:or|and|,)\s+(m|f|n))?(?:\s|$)', h.get('expansion') or '')
            if m: found |= {g for g in m.groups() if g}
    if not found: return None
    if joined: found = {joined.get(g, g) for g in found}
    if len(found) == 1: return found.pop()
    if found == {'m', 'f'}: return 'mf'
    if found == {'m', 'n'}: return 'mn'
    return None


GENDER_CODES = {'m': 'm', 'f': 'f', 'n': 'n', 'c': 'c', 'mf': ('m', 'f')}


def nb_gender(d):
    """A Bokmål noun's gender: m, f, n, or mf for a noun that takes en or ei (bok: boka, boken). From the senses' tags, the
    head line's g argument ("f,m", "n-p") or the template's name (nb-noun-m1, nb-noun-c for en/ei nouns)."""
    found = set()
    for s in d.get('senses', []):
        found |= {SENSE_GENDERS[t] for t in s.get('tags', []) if t in SENSE_GENDERS}
    for h in d.get('head_templates', []):
        if found: break
        g = (h.get('args') or {}).get('g') or ''
        found |= {part[0] for part in g.split(',') if part[:1] in ('m', 'f', 'n')}
        m = re.match(r'nb-noun-([mfnc])', h.get('name') or '')
        if not found and m: found = {'m', 'f'} if m.group(1) == 'c' else {m.group(1)}
    if 'c' in found: found = (found - {'c'}) | {'m', 'f'}
    if len(found) == 1: return found.pop()
    if found == {'m', 'f'}: return 'mf'
    if found == {'m', 'n'}: return 'mn'
    return None


LANGS = {
    'es': Lang(ES, gender=romance_gender),
    'fr': Lang(FR, gender=romance_gender),
    'it': Lang(IT, gender=romance_gender, stress_marked=True),
    'pt': Lang(PT, gender=romance_gender),
    'de': Lang(DE, keep_case=True, gender=lambda d: gender_from(d, GENDER_CODES)),
    # Dutch: masculine and feminine nouns both take "de", so for the table they are one gender, common.
    'nl': Lang(NL, min_verb=6, gender=lambda d: gender_from(d, GENDER_CODES, {'m': 'c', 'f': 'c'})),
    'sv': Lang(SV, min_verb=5, gender=lambda d: gender_from(d, GENDER_CODES)),
    'da': Lang(DA, min_verb=4, gender=lambda d: gender_from(d, GENDER_CODES)),
    # English: Wiktionary has a page for almost every noun, so only words with two senses or more are kept (1.3 MB otherwise).
    'nb': Lang(NB, min_verb=4, gender=nb_gender, prefer=NB_PREFER),
    'en': Lang(EN, min_verb=3, min_senses=2),
    'ru': Lang(RU, strip_marks='̀́', gender=lambda d: gender_from(d, GENDER_CODES)),
    'uk': Lang(UK, strip_marks='̀́', gender=lambda d: gender_from(d, GENDER_CODES)),
    'pl': Lang(PL, gender=lambda d: gender_from(d, GENDER_CODES)),
    # Finnish: compounds give Wiktionary over 120,000 nouns; those with one sense are left out (5 MB otherwise).
    'fi': Lang(FI, min_senses=2),
    'hi': Lang(HI, min_verb=8, gender=lambda d: gender_from(d, GENDER_CODES)),
    'ko': Lang(KO),
    'ja': Lang(JA, keep_case=True),
    'tr': Lang(TR),
    'ar': Lang(AR),
}

LETTERS = re.compile(r"^[\ẁ-ͯऀ-ॿ']+$")


def normaliser(lang):
    def norm(text):
        text = unicodedata.normalize('NFC', text)
        if not lang.keep_case: text = text.lower()
        if lang.strip: text = unicodedata.normalize('NFC', lang.strip.sub('', unicodedata.normalize('NFD', text)))
        return text.replace('’', "'")
    return norm


def bare(text):
    return ''.join(c for c in unicodedata.normalize('NFD', text) if not unicodedata.combining(c))


def written(f):
    """The form as books write it: Wiktionary's tables mark the stress (Italian pàrlo, Russian говорю́), and the page
    they link to is named as the word is written (parlo, говорю), so that name is taken when it differs only in marks."""
    form = f['form']
    links = f.get('links') or []
    if len(links) == 1:
        page = links[0][1].split('#')[0]
        if page != form and bare(page).lower() == bare(form).lower(): return page
    return form


def with_article_off(form, tags):
    """German tables print the weak and mixed adjective with its article (der große, am größten): the adjective alone."""
    if ' ' in form and ('includes-article' in tags or (form.startswith('am ') and 'superlative' in tags)):
        return form.split(' ')[-1]
    return form


def usable(form):
    return form and ' ' not in form and '-' not in form and LETTERS.match(form) and not (set(form) & IPA_ONLY) and not any(c.isdigit() for c in form)


def encode(form, word):
    if form is None: return '-'
    if form == word: return '='
    keep = 0
    while keep < min(len(form), len(word)) and form[keep] == word[keep]: keep += 1
    return f'{keep}{form[keep:]}' if keep else f'0{form}'


def only_form_of(d):
    senses = d.get('senses', [])
    return not senses or all('form-of' in (x.get('tags') or []) or x.get('form_of') for x in senses)


def main_kinds(entries, senses, min_senses):
    """The tables worth showing: a word's kind with at least a third as many senses as its main kind (English "big" is
    an adjective; its verb, "bigged", is left out), and at least `min_senses` senses."""
    most = {}
    for (word, _), n in senses.items(): most[word] = max(most.get(word, 0), n)
    return {key: value for key, value in entries.items() if senses[key] >= min_senses and senses[key] * 3 >= most[key[0]]}


def main():
    code = sys.argv[1]
    lang = LANGS[code]
    kinds = lang.kinds
    norm = normaliser(lang)
    entries, senses, pronouns, articles = {}, {}, {}, {}
    ar_homographs = {}  # Arabic verbs spelled alike without marks, after the first (see below)
    if code == 'ja':
        entries = {key: (cells, None) for key, cells in build_japanese(sys.stdin).items()}
    for line in ([] if code == 'ja' else sys.stdin):
        try: d = json.loads(line)
        except ValueError: continue
        kind = d.get('pos')
        if code == 'ko' and kind == 'adj': kind = 'verb'  # Korean adjectives conjugate as verbs do
        # Possessives and demonstratives (suo, meu, mon, questo, ce) change as adjectives do (9 Dec).
        if code in ROMANCE and kind == 'det': kind = 'adj'
        # Finnish se, tämä, joka, mikä... decline as nouns do; Wiktionary files most of them as determiners.
        if code == 'fi' and kind == 'det' and norm(d.get('word') or '') in FI_PRONOUNS: kind = 'pron'
        if kind == 'article':
            found = article_cells(code, d, norm) if d.get('word') else None
            if found: articles.setdefault(norm(d['word']), found)
            continue
        if code == 'hi' and kind in ('pron', 'det'):
            cells = hi_pronoun(d, norm) if d.get('word') else None
            if cells: pronouns.setdefault(norm(d['word']), cells)
            if cells or not any(f.get('form') == 'hi-adecl' for f in d.get('forms', [])): continue
        if code == 'hi' and kind in ('pron', 'det', 'postp') and any(f.get('form') == 'hi-adecl' for f in d.get('forms', [])):
            kind = 'adj'  # का, सा, ऐसा, कितना, अपना change as adjectives do
        if kind == 'pron' and code == 'ko':
            word = norm(d.get('word') or '')
            cells = ko_pronoun(word) if word and ' ' not in word and word not in KO_NOT_PRONOUNS and not ko_variant(d) else None
            if cells: pronouns.setdefault(word, cells)
            continue
        if kind == 'pron':
            if d.get('word'):
                for lemma, cells in pronoun_rows(code, d, norm): pronouns.setdefault(lemma, cells)
            continue
        if kind not in kinds or not d.get('word'): continue
        word = norm(d['word'])
        if ' ' in word or '-' in word: continue
        if code == 'ko' and kind == 'noun':
            if only_form_of(d): continue
            cells = ko_noun(word)
            if cells and (word, kind) not in entries: entries[(word, kind)] = (cells, None)
            continue
        if code == 'ar':
            # A participle sits under the verb's part of speech but declines as an adjective (ذَاهِب "going",
            # نَائِم "sleeping"): its table is an adjective's (Ane, 18 Dec 2026).
            if kind == 'verb' and any(f.get('form', '').startswith('ar-decl') and 'inflection-template' in f.get('tags', [])
                                      for f in d.get('forms', [])): kind = 'adj'
            # A participle is a form of its verb, but a reader meets it declined as an adjective: its table is kept.
            if kind not in AR or (only_form_of(d) and kind != 'adj'): continue
            key = (ar_key(d['word']), kind)
            forms = [(unicodedata.normalize('NFC', f['form']), set(f['tags'])) for f in d.get('forms', [])
                     if f.get('form') and f.get('tags') and not (set(f['tags']) & SKIP_ALWAYS - {'informal'})
                     and ' ' not in f['form'] and AR_LETTERS.match(f['form'])]
            cells = ar_cells(kind, forms)
            if kind == 'adj':
                canonical = next((unicodedata.normalize('NFC', f['form']) for f in d.get('forms', []) if 'canonical' in f.get('tags', [])), None)
                cells = ar_adj_from_head(cells, canonical, forms)
            filled = sum(1 for c in cells if c)
            # Two pages spelled alike without marks (درس: darasa, darrasa; معلم: maʿlam, muʿallim): the first, as the
            # panel's definition is the dictionary's first. A noun needs its two or its plural, a verb most persons.
            if filled >= (20 if kind == 'verb' else 3):
                if key not in entries: entries[key] = (cells, None)
                # Verbs spelled alike without marks (عَلِمَ "to know", عَلَّمَ "to teach"; مَكُنَ, مَكَّنَ): each keeps
                # its table, after the first, so that a print's vowels find its own verb (Ane, 18 Dec 2026).
                elif kind == 'verb' and cells[AR_PAST_3MS] and all(cells != other for other in [entries[key][0], *ar_homographs.get(key, [])]):
                    ar_homographs.setdefault(key, []).append(cells)
            continue
        if code == 'tr' and kind == 'verb':
            cells = tr_verb(word, d) if not only_form_of(d) else None
            if cells and (word, kind) not in entries:
                entries[(word, kind)] = (cells, None)
                senses[(word, kind)] = len(d.get('senses', []))
            continue
        if code not in ('es', 'ko') and only_form_of(d): continue  # Spanish and Korean keep the pages that are forms of another word (드리다)
        raw = first_table(d.get('forms', [])) if code == 'ko' else d.get('forms', [])
        forms = [(norm(with_article_off(written(f) if lang.stress_marked else f['form'], f['tags'])), set(f['tags']) - DROP_TAGS, set(f['tags']))
                 for f in raw if f.get('form') and f.get('tags')]
        forms = [(f, t) for f, t, all_tags in forms if usable(f) and f != '-' and not (all_tags & SKIP_ALWAYS)]
        if not forms: continue
        cells = [cell.find(word, forms, lang.prefer.get(cell.name)) for cell in kinds[kind]]
        names = [cell.name for cell in kinds[kind]]
        if kind == 'adj' and 'f.sg' in names:
            m, f = cells[names.index('m.pl')], cells[names.index('f.pl')]
            if cells[names.index('f.sg')] is None and m is not None and m == f: cells[names.index('f.sg')] = word
        filled = sum(1 for c in cells if c is not None) if kind == 'verb' else sum(1 for c, cell in zip(cells, kinds[kind]) if c is not None and cell.needs is not None)
        if filled == 0 or (kind == 'verb' and filled < lang.min_verb): continue
        key = (word, kind)
        senses[key] = senses.get(key, 0) + d.get('nsenses', len(d.get('senses', [])))
        if key not in entries: entries[key] = (cells, lang.gender(d) if kind == 'noun' and lang.gender else None)
    if code not in ('es', 'ko', 'ja', 'ar'): entries = main_kinds(entries, senses, lang.min_senses)
    if code in ('hi', 'fi'):
        # ये and वे (Finnish he, me, ne) have tables of their own, and are the "more than one" of यह and वह (hän, minä,
        # se): they are kept as those words' forms. The plural is the second cell of both languages' tables.
        plurals = {cells[1] for cells in pronouns.values() if cells[1] and cells[1] != cells[0]}
        pronouns = {lemma: cells for lemma, cells in pronouns.items() if lemma not in plurals and lemma not in HI_NOT_PRONOUNS}
    if code == 'hi':
        # A genitive's own page (मेरा, उसका) is the pronoun's form: it makes no table of its own.
        theirs = {form for cells in pronouns.values() for form in cells if form}
        entries = {key: value for key, value in entries.items() if key[1] != 'adj' or key[0] not in theirs}
    if code == 'nb':
        for lemma, cells in NB_PRONOUNS.items(): pronouns.setdefault(lemma, cells)
    for lemma, cells in pronouns.items(): entries[(lemma, 'pron')] = (cells, None)
    if pronouns: kinds = {**kinds, 'pron': FI_NOUN if code == 'fi' else KO['noun'] if code == 'ko' else HI_PRON if code == 'hi' else PRONOUNS[code]}
    for word, cells in articles.items(): entries[(word, 'art')] = (cells, None)
    if articles: kinds = {**kinds, 'art': ARTICLES[code]}
    out = [f'#hilight-paradigms 1 {code}'] + [f'@{k} ' + ' '.join(cell.name for cell in v) for k, v in kinds.items()]
    for (word, kind), (cells, gender) in sorted(entries.items()):
        out.append(f'{word}\t{kind}\t' + ' '.join(encode(c, word) for c in cells) + (f'\t{gender}' if gender else ''))
        # Under its vowelled headword, so that the word's own table (of(word)) stays the first verb's: the app finds
        # these by their forms (lemmasOf) and reads the headword without marks as the dictionary word.
        for more in ar_homographs.get((word, kind), []):
            head = more[AR_PAST_3MS]
            out.append(f'{head}\t{kind}\t' + ' '.join(encode(c, head) for c in more))
    data = ('\n'.join(out) + '\n').encode()
    with open(f'public/forms/paradigms.{code}.txt.gz', 'wb') as fh:
        fh.write(gzip.compress(data, 9, mtime=0))
    counts = {}
    for _, kind in entries: counts[kind] = counts.get(kind, 0) + 1
    print(code, counts, len(data), 'bytes raw', file=sys.stderr)


if __name__ == '__main__':
    main()
