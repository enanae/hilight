/**
 * Vocabulary's saved phrases in their dictionary forms (phrases/dictionary-form.ts): the phrase as read until the
 * language's forms and verb tables are in, then its form. A phrase whose form differs and that only a machine
 * translation defines gets that form translated, one at a time, kept with the phrase so that it is made once.
 */
import { useEffect } from 'preact/hooks';
import { loadParadigms } from '../../../forms/paradigms';
import { dictionaryFormOf, needsFormTranslation, verbFormIn } from '../../../phrases/dictionary-form';
import { forms } from '../../../phrases/forms';
import { phraseStore, type SavedPhrase } from '../../../phrases/store';
import { translateAlone } from '../../../phrases/translate-phrase';
import { targetLanguage, translationSupport } from '../../../translate/translator';
import { useAnswer } from '../../use-answer';

/** The phrase's dictionary form, for the list and the phrase's page. */
export type PhraseForm = (row: SavedPhrase) => string;

const asRead: PhraseForm = (row) => row.text;

export function usePhraseForms(open: boolean, lang: string, saved: readonly SavedPhrase[]): PhraseForm {
  const table = useAnswer({
    about: [lang],
    ask: open ? () => Promise.all([loadParadigms(lang).catch(() => null), forms.load(lang)]).then(([read]) => read) : null,
  });
  const formOf: PhraseForm =
    table ? ((verbForm) => (row: SavedPhrase) => dictionaryFormOf(row, (word) => forms.formOf(lang, word), verbForm))(verbFormIn(table)) : asRead;
  // The forms that differ get their own translation, where this device can make one without a download or a question.
  const wanted = saved.filter((row) => needsFormTranslation(row, formOf(row))).map((row) => `${row.id}\n${formOf(row)}`).join('\n\n');
  useEffect(() => {
    if (!open || wanted === '') return;
    let live = true;
    void (async () => {
      const to = targetLanguage(lang);
      if ((await translationSupport(lang, to).catch(() => null)) !== 'ready') return;
      for (const item of wanted.split('\n\n')) {
        const [id, form] = item.split('\n') as [string, string];
        if (!live) return;
        const text = await translateAlone(form, lang, to).catch(() => null);
        const row = phraseStore.get(lang, id);
        if (!live || !text || !row) continue;
        await phraseStore.put({ ...row, formTranslation: { form, text } });
      }
    })();
    return () => void (live = false);
  }, [open, lang, wanted]);
  return formOf;
}
