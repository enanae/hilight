/**
 * The downloads HiLight can keep for reading offline, as the Storage page lists them: translation of sentences, voices,
 * and each language's pack, word forms and dictionary, with what each is for, its size, and how to remove it or get it.
 */
import { percentText } from '../../../percent';
import { analyserFor } from '../../../text/analysers/index';
import { modelBase } from '../../../translate/model-base';
import { removeTranslationData } from '../../../translate/translator';
import { removeVoices } from '../../../voice/built-in-voice';
import { analyserState, removeAnalyserFile, setAnalyserEnabled } from '../../analysers';
import { reader } from '../../book-reader';
import { formTableBytes, formTableLoads, formTablesEnabled, formTablesManifest, removeFormTableData, setFormTablesEnabled } from '../../form-tables';
import { dictionaryBytes, dictionaryLoads, dictionarySize, dropDictionary, getDictionary } from '../../offline-dictionaries';
import { pressWord } from '../../input-modality';
import { analyserDownloaded, LANGUAGES, language, languageName } from '../../state';

export interface Download {
  key: string;
  name: string;
  /** What it is for. */
  use: string;
  /** What it takes on the device now; 0 when it is not there. */
  bytes: number;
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
      note: state.kind === 'loading' ? `Downloading ${percentText(state.progress)}` : state.kind === 'failed' ? 'Could not load it. Press Download to try again.' : undefined,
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
  const openLanguage = () => (reader.book.value ? language.value : undefined);
  return {
    key: `forms-${code}`,
    language: code,
    name: `${languageName(code)} word forms`,
    use: wordFormsUse(code),
    bytes,
    size: (formTablesManifest.value?.languages[code]?.files ?? []).reduce((sum, file) => sum + file.bytes, 0),
    note: formTableLoads.value[code] === 'loading' ? 'Downloading' : bytes === 0 && formTablesEnabled(code) ? `HiLight downloads it when you open a book in ${languageName(code)}.` : undefined,
    remove: async () => {
      setFormTablesEnabled(code, false, openLanguage());
      await removeFormTableData(code);
    },
    get: formTablesEnabled(code) ? undefined : () => setFormTablesEnabled(code, true, openLanguage()),
  };
}

/** Why a dictionary download stopped, said over its Download button. */
function dictionaryFailed(reason: 'offline' | 'no-room' | 'failed', code: string): string {
  if (reason === 'offline') return 'This device is offline. Connect to the internet and press Download again.';
  if (reason === 'no-room') return 'There is not enough room on this device. Remove other downloads and press Download again.';
  return `Could not download the ${languageName(code)} dictionary. Press Download to try again.`;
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
      note: load?.kind === 'loading' ? `Downloading: ${percentText(load.progress)}` : load?.kind === 'failed' ? dictionaryFailed(load.reason, code) : undefined,
      remove: () => dropDictionary(code),
      get: load?.kind === 'loading' ? undefined : () => void getDictionary(code),
    },
  ];
}
