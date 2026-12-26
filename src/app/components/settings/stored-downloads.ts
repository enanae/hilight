/**
 * The downloads HiLight can keep for reading offline, as the Storage page lists them: translation of sentences, voices,
 * and each language's pack, word forms and dictionary, with what each is for, its size, and how to remove it or get it.
 */
import { analyserFor } from '../../../text/analysers/index';
import { modelBase } from '../../../translate/model-base';
import { removeTranslationData } from '../../../translate/translator';
import { removeVoices } from '../../../voice/built-in-voice';
import { analyserState, removeAnalyserFile, setAnalyserEnabled } from '../../analysers';
import { reader } from '../../book-reader';
import { formTableBytes, formTableLoads, formTablesEnabled, formTablesManifest, getFormTable, removeFormTableData, setFormTablesEnabled } from '../../form-tables';
import { dictionaryBytes, dictionaryLeftovers, dictionaryLoads, dictionarySize, dropDictionary, getDictionary } from '../../offline-dictionaries';
import { downloadText } from '../../download-state';
import { pressWord } from '../../input-modality';
import { analyserDownloaded, analyserLeftovers, LANGUAGES, language, languageName } from '../../state';

export interface Download {
  key: string;
  name: string;
  /** What it is for. */
  use: string;
  /** What it takes on the device now; 0 when it is not there. */
  bytes: number;
  /** What a download that was cut off left on the device, from which it goes on; 0 or absent when it is whole or not there. */
  partly?: number;
  /** What it takes once downloaded, where that is known. */
  size?: number;
  /** How the download goes or why it stopped, or when it comes: said in place of what it is for. */
  note?: string;
  remove: () => Promise<void> | void;
  /** Get it now; none while it downloads, or when HiLight gets it by itself. */
  get?: () => void;
  /** The language whose data it is, for data of one language. */
  language?: string;
}

/** What the downloads take on the device, those only partly there included. */
export const bytesTaken = (downloads: readonly Download[]): number => downloads.reduce((sum, { bytes, partly = 0 }) => sum + bytes + partly, 0);

const MB = 1e6;

/** What is measured for the downloads without a state of their own (storage-use.ts). */
export interface MeasuredDownloads {
  translation: number;
  voices: number;
}

/** Every download this build knows, on the device or not. */
export function downloads(measured: MeasuredDownloads): Download[] {
  return [
    ...translationDownload(measured.translation),
    ...voicesDownload(measured.voices),
    ...LANGUAGES.flatMap(({ code }) => languagePack(code)),
    ...Object.keys(formTablesManifest.value?.languages ?? {}).map(wordForms),
    ...Object.keys(dictionaryBytes.value).flatMap(dictionary),
  ];
}

function translationDownload(bytes: number): Download[] {
  if (bytes === 0 && !modelBase()) return [];
  return [
    {
      key: 'translation',
      name: 'Translation of sentences',
      use: 'For translating without the internet',
      bytes,
      note: bytes === 0 ? 'HiLight downloads it the first time you translate a sentence.' : undefined,
      remove: removeTranslationData,
    },
  ];
}

/** HiLight's own voices for reading aloud, once one is on the device: they are kept, and can be removed, together. */
function voicesDownload(bytes: number): Download[] {
  if (bytes === 0) return [];
  return [{ key: 'voices', name: 'Voices for reading aloud', use: 'For listening without the internet', bytes, remove: removeVoices }];
}

function languagePack(code: string): Download[] {
  const info = analyserFor(code);
  if (!info) return [];
  const state = analyserState(code);
  return [
    {
      key: `analyser-${code}`,
      language: code,
      name: `${languageName(code)} language pack`,
      use: `For finding the words in ${languageName(code)} text`,
      bytes: analyserDownloaded.value[code] === true ? info.sizeMb * MB : 0,
      size: info.sizeMb * MB,
      note: state.kind === 'loading' || state.kind === 'failed' ? downloadText(state, `the ${languageName(code)} language pack`) : undefined,
      partly: state.kind === 'loading' ? 0 : analyserLeftovers.value[code],
      remove: () => removeAnalyserFile(code),
      get: state.kind === 'loading' ? undefined : () => setAnalyserEnabled(code, true),
    },
  ];
}

/** A form met in a book and its dictionary form, for the languages where one pair says at once what word forms are for. */
const FORM_EXAMPLES: Record<string, readonly [form: string, dictionaryForm: string]> = {
  es: ['fuimos', 'ir'],
  pt: ['fomos', 'ir'],
  it: ['andiamo', 'andare'],
  fr: ['allons', 'aller'],
  de: ['ging', 'gehen'],
  nl: ['ging', 'gaan'],
  da: ['gik', 'gå'],
  nb: ['gikk', 'gå'],
  sv: ['gick', 'gå'],
};

function wordFormsUse(code: string): string {
  const example = FORM_EXAMPLES[code];
  return example ? `For finding “${example[1]}” when you ${pressWord().toLowerCase()} “${example[0]}”` : 'For finding the dictionary form of a word';
}

function wordForms(code: string): Download {
  const bytes = formTableBytes.value[code] ?? 0;
  const load = formTableLoads.value[code];
  const openLanguage = () => (reader.book.value ? language.value : undefined);
  return {
    key: `forms-${code}`,
    language: code,
    name: `${languageName(code)} word forms`,
    use: wordFormsUse(code),
    bytes,
    size: (formTablesManifest.value?.languages[code]?.files ?? []).reduce((sum, file) => sum + file.bytes, 0),
    note: load && load.kind !== 'on' ? downloadText(load, `the ${languageName(code)} word forms`) : bytes === 0 && formTablesEnabled(code) ? `HiLight downloads it when you open a book in ${languageName(code)}.` : undefined,
    remove: async () => {
      setFormTablesEnabled(code, false, openLanguage());
      await removeFormTableData(code);
    },
    get: load?.kind === 'loading' ? undefined : () => void getFormTable(code, openLanguage()),
  };
}

/** The language's dictionary for looking words up offline (offline-dictionaries.ts): downloaded only when asked. */
function dictionary(code: string): Download[] {
  const size = dictionarySize(code);
  const bytes = dictionaryBytes.value[code] ?? 0;
  if (size === 0 && bytes === 0) return [];
  const load = dictionaryLoads.value[code];
  return [
    {
      key: `dictionary-${code}`,
      language: code,
      name: `${languageName(code)} dictionary`,
      use: 'For looking up words without the internet',
      bytes,
      size,
      partly: load?.kind === 'loading' ? 0 : dictionaryLeftovers.value[code],
      note: downloadText(load, `the ${languageName(code)} dictionary`),
      remove: () => dropDictionary(code),
      get: load?.kind === 'loading' ? undefined : () => void getDictionary(code),
    },
  ];
}
