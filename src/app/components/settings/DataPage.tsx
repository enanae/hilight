/**
 * Your data (story S8): a small line drawing of where data goes, then three
 * flat sections. Goes out: the dictionary and fetching ahead, as pill values
 * on their rows (the same settings as on the Language sentence). Comes in: a
 * bar of what is stored on this device and one row per download with its
 * size and Remove; a download not on the device is a dashed row with Get.
 * Stays here: what never leaves the device, and the use record's switch.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { analyserFor } from '../../../text/analysers/index';
import { modelBase } from '../../../translate/model-base';
import { removeTranslationData, translationDataOnDevice } from '../../../translate/translator';
import { analyserState, refreshAnalyserDownloaded, removeAnalyserFile, setAnalyserEnabled } from '../../analysers';
import { formTableBytes, formTableLoads, formTablesEnabled, formTablesManifest, refreshFormTables, removeFormTableData, setFormTablesEnabled } from '../../form-tables';
import { reader } from '../../actions';
import { LANGUAGES, analyserDownloaded, language, languageName } from '../../state';
import { deleteUseRecord, downloadUseRecord, hasUseRecord, setUseRecord, useRecordOn, useRecordVersion } from '../../use-record';
import { LiveRegion } from '../LiveRegion';
import { DictionaryPill, FetchAheadPill, usesOwnDictionary } from './DictionaryChoices';
import { BookSection, BookSwitch, SmallAction } from './parts';
import { wifiHint } from './DictionaryChoices';

export function DataPage(): JSX.Element {
  return (
    <div class="book-page-body">
      <BookSection title="Where your data goes">
        <DataDrawing ownDictionary={usesOwnDictionary(language.value)} />
      </BookSection>
      <BookSection title="Goes out">
        <div class="ink-sentence data-rows">
          <div class="data-row">
            <span class="data-row-text">
              Dictionary
              <span class="try-hint">Gets the word you look up, nothing else</span>
            </span>
            <DictionaryPill />
          </div>
          <div class="data-row">
            <span class="data-row-text">
              Fetch words before reading
              <span class="try-hint">{`Sends the dictionary the new words on the page you are reading, a few at a time${wifiHint()}`}</span>
            </span>
            <FetchAheadPill />
          </div>
        </div>
        <p class="try-hint">HiLight and anyone else get nothing: no account, no analytics, no ads, no trackers.</p>
      </BookSection>
      <BookSection title="Comes in">
        <Downloads />
      </BookSection>
      <BookSection title="Stays here">
        <p class="try-hint">{`Your books, words, levels and corrections never leave this ${deviceNoun()}. Sentences you translate are translated on this ${deviceNoun()} too.`}</p>
        <BackupRow />
        <UseRecord />
      </BookSection>
    </div>
  );
}

/** The reader's device in the drawing: a phone upright, a tablet wider, a computer as a screen on a stand. */
function DevicePicture({ noun }: { noun: ReturnType<typeof deviceNoun> }): JSX.Element {
  if (noun === 'phone') {
    return (
      <>
        <rect x="136" y="14" width="44" height="76" rx="7" />
        <path d="M152 22h12" />
      </>
    );
  }
  if (noun === 'tablet') return <rect x="130" y="18" width="56" height="72" rx="6" />;
  return (
    <>
      <rect x="128" y="24" width="60" height="44" rx="3" />
      <path d="M158 68v14M144 86h28" />
    </>
  );
}

/** In from the left: downloads and books, into this device. Out on the right: a solid arrow to the dictionary, dashed ones ending in a cross to HiLight and to others. */
function DataDrawing({ ownDictionary }: { ownDictionary: boolean }): JSX.Element {
  return (
    <figure class="data-drawing">
      <svg viewBox="0 0 320 120" role="img" aria-labelledby="data-drawing-caption">
        <g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
          <DevicePicture noun={deviceNoun()} />
          <path d="M70 44h60M124 40l6 4-6 4" />
          <path d="M70 84h60M124 80l6 4-6 4" />
          <path d="M186 30h54M234 26l6 4-6 4" />
          <path d="M186 62h46M186 94h46" stroke-dasharray="4 4" />
          <path d="M234 58l8 8M242 58l-8 8M234 90l8 8M242 90l-8 8" />
        </g>
        <g class="data-drawing-text">
          <text x="0" y="40" class="data-drawing-name">Downloads</text>
          <text x="0" y="54">once, by you</text>
          <text x="0" y="80" class="data-drawing-name">Books</text>
          <text x="0" y="94">that you open</text>
          <text x="158" y="108" text-anchor="middle">{`This ${deviceNoun()}`}</text>
          <text x="246" y="26" class="data-drawing-name">{ownDictionary ? 'Your dictionary' : 'Dictionary'}</text>
          <text x="246" y="40">words only</text>
          <text x="248" y="62" class="data-drawing-name">HiLight</text>
          <text x="248" y="76">nothing</text>
          <text x="248" y="94" class="data-drawing-name">Others</text>
          <text x="248" y="108">nothing</text>
        </g>
      </svg>
      <figcaption id="data-drawing-caption" class="visually-hidden">
        Downloads, once by you, and the books you open come into this {deviceNoun()}. Only the words you look up go out, to the dictionary. HiLight and others get nothing.
      </figcaption>
    </figure>
  );
}

/** The bar's colours, as the mockup draws them: the settings parts' violet, teal, gold, blue and grey. */
const STORAGE_COLOURS: Record<Stored['colour'], string> = { violet: '#7353d6', teal: '#168383', amber: '#d6a00c', blue: '#2f6fd6', grey: '#8d877d' };

/** What the reader holds: a phone (a small touch screen), a tablet (a large one) or a computer. */
export function deviceNoun(): 'phone' | 'tablet' | 'computer' {
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  if (!touch) return 'computer';
  return Math.min(window.screen.width, window.screen.height) < 600 ? 'phone' : 'tablet';
}

/** One kind of stored data: its row in the list and its share of the bar. */
interface Stored {
  key: string;
  name: string;
  bytes: number;
  /** The bar's and the dot's colour (STORAGE_COLOURS). */
  colour: 'violet' | 'teal' | 'amber' | 'blue' | 'grey';
  /** A note instead of the size, for a download in progress or that failed. */
  note?: string;
  remove?: () => Promise<void> | void;
  /** For a download not on the device: get it (now, or with the next book in that language). */
  get?: () => void;
  /** The language whose data it is, for data of one language. */
  language?: string;
}

const MB = 1e6;

function sizeText(bytes: number): string {
  return bytes >= 10 * MB ? `${Math.round(bytes / MB)} MB` : `${(bytes / MB).toFixed(1)} MB`;
}

/** The bar of what is stored, and a row per download; books and words are what the device's storage holds besides. */
function Downloads(): JSX.Element {
  const [translation, setTranslation] = useState<number | null>(null);
  const [usage, setUsage] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const refreshTranslation = () => translationDataOnDevice().then(({ bytes }) => setTranslation(bytes), () => setTranslation(0));
  useEffect(() => {
    void refreshTranslation();
    void refreshFormTables();
    for (const { code } of LANGUAGES) if (analyserFor(code)) void refreshAnalyserDownloaded(code);
    void navigator.storage?.estimate?.().then(({ usage: used }) => setUsage(used ?? null), () => setUsage(null));
  }, []);

  // A download not on the device is listed for the language being read only: the others would be a long list of languages.
  const rows = storedRows(translation, () => void refreshTranslation()).filter((row) => row.bytes > 0 || !row.language || row.language === language.value);
  const downloads = rows.reduce((sum, row) => sum + row.bytes, 0);
  const books: Stored = { key: 'books', name: 'Your books and words', bytes: Math.max(0, (usage ?? 0) - downloads), colour: 'grey' };
  const all = usage === null ? rows : [...rows, books];
  const total = all.reduce((sum, row) => sum + row.bytes, 0);
  const manifest = formTablesManifest.value;

  async function remove(row: Stored): Promise<void> {
    setConfirming(null);
    await row.remove?.();
  }

  return (
    <>
      {total > 0 && (
        <>
          <div class="storage-bar" aria-hidden="true">
            {all
              .filter((row) => row.bytes > 0)
              .map((row) => (
                <span key={row.key} style={{ width: `${(row.bytes / total) * 100}%`, background: STORAGE_COLOURS[row.colour] }} />
              ))}
          </div>
          <p class="try-hint">{sizeText(total)} stored on this {deviceNoun()}</p>
        </>
      )}
      <ul class="storage-rows">
        {all.map((row) => {
          const missing = row.bytes === 0 && row.key !== 'books';
          return (
            <li key={row.key} class={'storage-row' + (missing ? ' storage-row-missing' : '')}>
              <span class="storage-dot" style={{ background: STORAGE_COLOURS[row.colour] }} aria-hidden="true" />
              <span class="storage-name">
                {row.name}
                {(row.note || missing) && <span class="storage-note">{row.note ?? `Not on this ${deviceNoun()}`}</span>}
              </span>
              <span class="storage-size">{row.note || missing ? '' : sizeText(row.bytes)}</span>
              {confirming === row.key ? (
                <span class="storage-confirm">
                  <SmallAction danger label={`Remove ${row.name} for now`} onClick={() => void remove(row)}>
                    Remove
                  </SmallAction>
                  <SmallAction onClick={() => setConfirming(null)}>Keep</SmallAction>
                </span>
              ) : row.remove && !missing ? (
                <SmallAction label={`Remove ${row.name}`} onClick={() => setConfirming(row.key)}>
                  Remove
                </SmallAction>
              ) : row.get ? (
                <SmallAction label={`Get ${row.name}`} onClick={row.get}>
                  Get
                </SmallAction>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ul>
      <LiveRegion text={confirming ? `Remove ${all.find((r) => r.key === confirming)?.name ?? ''}? It downloads again when needed.` : null} />
      {manifest && <Sources />}
    </>
  );
}

/** The downloads this build knows: translation for sentences, each language's word data and word forms. */
function storedRows(translation: number | null, afterTranslationRemoved: () => void): Stored[] {
  const rows: Stored[] = [];
  if (translation !== null && (translation > 0 || modelBase())) {
    rows.push({
      key: 'translation',
      name: 'Translation for sentences',
      bytes: translation,
      colour: 'violet',
      note: translation === 0 ? 'Comes when you translate' : undefined,
      remove: async () => {
        await removeTranslationData();
        afterTranslationRemoved();
      },
    });
  }
  for (const { code } of LANGUAGES) {
    const info = analyserFor(code);
    if (!info) continue;
    const state = analyserState(code);
    const onDevice = analyserDownloaded.value[code] === true;
    rows.push({
      key: `analyser-${code}`,
      language: code,
      name: `${languageName(code)} word data`,
      bytes: onDevice ? info.sizeMb * MB : 0,
      colour: 'teal',
      note: state.kind === 'loading' ? `Downloading ${Math.round(state.progress * 100)}%` : state.kind === 'failed' ? 'Could not be loaded' : undefined,
      remove: () => removeAnalyserFile(code),
      get: state.kind === 'loading' ? undefined : () => setAnalyserEnabled(code, true),
    });
  }
  const manifest = formTablesManifest.value;
  for (const [code, { files }] of Object.entries(manifest?.languages ?? {})) {
    const bytes = formTableBytes.value[code] ?? 0;
    const size = files.reduce((sum, file) => sum + file.bytes, 0);
    const load = formTableLoads.value[code];
    rows.push({
      key: `forms-${code}`,
      language: code,
      name: `${languageName(code)} word forms`,
      bytes,
      colour: 'amber',
      note: load === 'loading' ? `Downloading (${sizeText(size)})` : bytes === 0 && formTablesEnabled(code) ? `Comes when you open a book in ${languageName(code)}` : undefined,
      remove: async () => {
        setFormTablesEnabled(code, false, reader.book.value ? language.value : undefined);
        await removeFormTableData(code);
      },
      get: formTablesEnabled(code) ? undefined : () => setFormTablesEnabled(code, true, reader.book.value ? language.value : undefined),
    });
  }
  return rows;
}

/** Where the word forms come from and their licences, as the licences ask. */
function Sources(): JSX.Element | null {
  const manifest = formTablesManifest.value;
  if (!manifest) return null;
  const files = Object.values(manifest.languages).flatMap(({ files }) => files);
  return (
    <details class="data-sources">
      <summary>Sources and licences</summary>
      {[...new Map(files.map((file) => [`${file.credit}\n${file.changes}`, file])).values()].map((file) => (
        <p key={file.path} class="try-hint">
          {file.credit} Licence:{' '}
          <a href={file.licenceUrl} target="_blank" rel="noopener noreferrer">
            {file.licence}
          </a>
          . Changes: {file.changes}
        </p>
      ))}
      <p class="try-hint">
        <a href={`${import.meta.env.BASE_URL}forms/${manifest.notice}`} target="_blank" rel="noopener noreferrer">
          Full notice
        </a>
      </p>
    </details>
  );
}

/** The use record's switch; once it holds counts, a copy of it as a file, and deleting it after one question. No counts are shown here. */
/**
 * The backup: one file with the reader's words, levels and books, which is
 * also how they move to another device or to the Home Screen app (story Q8:
 * a reader with two devices should not think their words are lost).
 */
function BackupRow(): JSX.Element {
  return (
    <div class="ink-sentence data-rows">
      <div class="data-row">
        <span class="data-row-text">
          Backup file
          <span class="try-hint">Your words and levels in one file. It is also how you move them to another device or to the Home Screen app: open it there with Import, in the word list's More menu</span>
        </span>
        <SmallAction onClick={() => void import('../../backup').then((m) => m.downloadBackup())}>Back up</SmallAction>
      </div>
    </div>
  );
}

function UseRecord(): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  void useRecordVersion.value;
  const kept = hasUseRecord();
  return (
    <>
      <BookSwitch
        label="Keep a use record"
        hint="When you read, for your own look back"
        checked={useRecordOn.value}
        onChange={(on) => {
          setUseRecord(on);
          setConfirming(false);
        }}
      />
      <p class="try-actions" role="status">
        {confirming ? (
          <>
            Delete every count? This can't be undone.{' '}
            <SmallAction
              danger
              onClick={() => {
                deleteUseRecord();
                setConfirming(false);
                setSaved(null);
              }}
            >
              Delete
            </SmallAction>{' '}
            <SmallAction onClick={() => setConfirming(false)}>Keep it</SmallAction>
          </>
        ) : (
          kept && (
            <>
              {saved !== null && `Saved ${saved}. `}
              <SmallAction onClick={() => setSaved(downloadUseRecord())}>Save as a file</SmallAction> <SmallAction onClick={() => setConfirming(true)}>Delete the record</SmallAction>
            </>
          )
        )}
      </p>
    </>
  );
}
