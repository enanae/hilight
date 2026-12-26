import { describe, expect, it } from 'vitest';
import { classInSentence } from '../src/app/class-in-sentence';
import { fittingSense } from '../src/dictionary/sense-fit';
import { QUESTION_WORD, isQuestionWord } from '../src/text/question-words';

/** Whether the word in brackets asks, in its sentence. */
function asks(lang: string, marked: string): boolean {
  const [, before = '', word = '', after = ''] = /^(.*)\[(.+)\](.*)$/u.exec(marked) ?? [];
  return isQuestionWord(before, lang, word, after);
}

const ASKING: readonly (readonly [string, string])[] = [
  ['ru', '[Что] ты делаешь?'],
  ['ru', 'А [как] дела?'],
  ['ru', 'Я не знаю, [как] решить это.'],
  ['ru', 'На [что] ты смотришь?'],
  ['uk', '[Що] ти робиш?'],
  ['uk', '[Який] гарний!'],
  ['de', '[Wie] geht es dir?'],
  ['de', 'Und [wie] alt bist du?'],
  ['it', '[Che] bello!'],
  ['it', 'Di [che] colore è?'],
  ['it', '[Perché] piangi?'],
  ['pt', '[Como] estás?'],
  ['pt', 'A [que] horas chegas?'],
  ['fr', '[Que] fais-tu ?'],
  ['fr', '« [Qui] est là ? »'],
  ['da', '[Hvor] gammel er du?'],
  ['nb', 'Jeg vet ikke [hvor] mye det koster.'],
];

const NOT_ASKING: readonly (readonly [string, string])[] = [
  ['ru', 'Я знаю, [что] он придёт.'],
  ['ru', 'Белый [как] снег.'],
  ['ru', 'Так [как] работать нельзя, мы ждём.'],
  ['uk', 'Будинок, [який] стоїть там.'],
  ['de', 'Bist du so groß [wie] ich?'],
  ['it', 'So [che] viene.'],
  ['it', 'È una "valanga di soldi" [che] ti cade addosso?'],
  ['pt', 'Branco [como] a neve.'],
  ['fr', '[Que] la fête commence !'],
  ['fr', 'La femme [qui] rit.'],
  ['da', '[Hvor] bor du?'],
  ['es', '[Como] sea.'],
];

describe('a word that asks in a question and joins inside a sentence', () => {
  it.each(ASKING)('%s: asks in "%s"', (lang, sentence) => expect(asks(lang, sentence)).toBe(true));
  it.each(NOT_ASKING)('%s: does not ask in "%s"', (lang, sentence) => expect(asks(lang, sentence)).toBe(false));

  it('takes HiLight\'s own "what" or "how", never the dictionary\'s', () => {
    const senses = [
      { partOfSpeech: 'Conjunction', text: 'as, like', ownSense: true as const },
      { partOfSpeech: 'Adverb', text: 'how', ownSense: true as const },
      { partOfSpeech: 'Adverb', text: 'how much' },
    ];
    expect(fittingSense(senses, null, QUESTION_WORD)).toBe(1);
  });

  it('is the word\'s class in its sentence', () => {
    expect(classInSentence('', 'de', 'Wie', ' geht es dir?')).toBe(QUESTION_WORD);
    expect(classInSentence('', 'sv', 'Var', ' bor du?')).toBe('adverb');
    expect(classInSentence('', 'sv', 'Var', ' du där?')).not.toBe('adverb');
    expect(classInSentence('Dove ', 'it', 'abiti', '?')).toBe('verb');
  });
});
