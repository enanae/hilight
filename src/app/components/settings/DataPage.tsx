/**
 * Your data (story S8). Data's tab: a drawn row that opens what leaves the device, your words, and Forget. What leaves
 * the device: where your data goes, drawn with each outside service and its control (WhereDataGoes, story GT7), "More
 * about each" in full; Comes in: a bar of what is stored on this device and one row per download with its size and
 * Remove (a download not on the device is a dashed row with Get); Stays here: the use record's switch.
 */
import { PlacedMessage } from '../PlacedMessage';
import { whileWorking } from '../../while-working';
import { percentText } from '../../../percent';
import { Icon } from '../Icon';
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { analyserFor } from '../../../text/analysers/index';
import { modelBase } from '../../../translate/model-base';
import { removeTranslationData, targetLanguage, translationDataOnDevice, translationSupport, type TranslationSupport } from '../../../translate/translator';
import { FAMILY_LANGUAGES } from '../../../families/families';
import languageFiles from '../../language-files.json';
import { canSpeak, listenVoice } from '../../../sound/speech';
import { removeVoices, storedVoiceData } from '../../../voice/built-in-voice';
import { usesBuiltIn } from '../../listen';
import { builtInVoice, ENGINE_NAMES } from '../../../voice/voice-table';
import { analyserState, refreshAnalyserDownloaded, removeAnalyserFile, setAnalyserEnabled } from '../../analysers';
import { formTableBytes, formTableLoads, formTablesEnabled, formTablesManifest, refreshFormTables, removeFormTableData, setFormTablesEnabled } from '../../form-tables';
import { dictionaryBytes, dictionaryLoads, dictionarySize, dropDictionary, getDictionary, refreshDictionary } from '../../offline-dictionaries';
import { reader } from '../../book-reader';
import { LANGUAGES, analyserDownloaded, language, languageName } from '../../state';
import { deleteUseRecord, downloadUseRecord, hasUseRecord, setUseRecord, useRecordOn, useRecordVersion } from '../../use-record';
import { LiveRegion } from '../LiveRegion';
import { countToForget, FORGET_ROW, forgetWords, type WordsToForget } from '../../forget-words';
import { useBookScan } from '../vocab/use-book-scan';
import { bookSplitting, levels, vocabularyVersion } from '../../state';
import { formatCount } from '../../format';
import { savedWordCount } from '../../../vocab/word-count';
import { KEEP_CHANGES_DAYS } from '../../../vocab/changes';
import { titleOf } from '../../book-titles';
import { openCopies } from '../../copies';
import { backupNotes, backupRemind, backupTimes } from '../../backup-settings';
import { looksUpOwnDictionary } from './DictionaryChoices';
import { BookSection, TickRow, CardSection, SmallAction } from './parts';
import type { SettingsPage } from '../../settings-book';
import { useRemoval } from './use-removal';
import { wifiHint } from './DictionaryChoices';
import { WhereDataGoes } from './WhereDataGoes';
import { freePart, nearlyFull, otherPart, spaceParts, spaceUse, type SpacePart, type SpaceUse } from '../../space';

export function DataPage({ onGo }: { onGo(page: SettingsPage): void }): JSX.Element {
  // "your dictionary" only once a link is saved: until then words still go to Wiktionary (F-039).
  const dictionary = looksUpOwnDictionary(language.value) ? 'your dictionary' : 'Wiktionary';
  return (
    <div class="book-page-body settings-rows">
      <div class="card-section-card">
        <button type="button" class="settings-row settings-row-page data-goes-row" onClick={() => onGo('privacy')}>
          <span class="data-goes-lines">
            <span class="data-goes-line">
              <span class="data-goes-pic" aria-hidden="true">
                <DeviceSmall />
                <ArrowSmall />
                <GlobeSmall />
              </span>
              {`Words from your book go to ${dictionary}`}
            </span>
            <span class="data-goes-line data-goes-stays">
              <span class="data-goes-pic" aria-hidden="true">
                <DeviceSmall />
              </span>
              {`Your books, words and notes stay on this ${deviceNoun()}`}
            </span>
          </span>
          <Icon name="chevron-right" class="row-go" />
        </button>
      </div>
      <CardSection title="Your words">
        <div class="settings-row-block">
          <div class="settings-row-actions">
            <SmallAction onClick={whileWorking(() => import('../../backup').then((m) => m.saveCopy({ place: 'data', key: 'copy' })))}>
              <Icon name="share" size={18} />
              Back up now
            </SmallAction>
            <SmallAction onClick={openCopies}>Backups</SmallAction>
          </div>
          <PlacedMessage place="data" itemKey="copy" class="data-row-message" />
        </div>
        {/* What a backup holds and the reminder are chosen here; saving and opening are in Backups (story KW15). */}
        <TickRow label="Remind me to back up" hint="Once a week, when many of your words have changed" checked={backupRemind.value} onChange={(on) => (backupRemind.value = on)} />
        <TickRow label="Include my notes in backups" checked={backupNotes.value} onChange={(on) => (backupNotes.value = on)} />
        <TickRow label="Include my reading log in backups" checked={backupTimes.value} onChange={(on) => (backupTimes.value = on)} />
      </CardSection>
      <SpaceCard />
      <ForgetCard />
      <DeleteEverythingCard />
    </div>
  );
}

/**
 * Space on this device (R22 mats-2): how much HiLight keeps and how much more fits, a warning when it is nearly full,
 * and what takes the room, biggest first, with Remove on the parts that can go safely (a book's file, the older
 * entries of the reading diary, an older copy of the words). Removing one saves at once whatever waited for room.
 */
function SpaceCard(): JSX.Element {
  const [use, setUse] = useState<SpaceUse | null>(null);
  const [kept, setKept] = useState<SpacePart[] | null>(null);
  const [translation, setTranslation] = useState<number | null>(null);
  const [voiceBytes, setVoiceBytes] = useState(0);
  const removal = useRemoval();
  const measureTranslation = () => translationDataOnDevice().then(({ bytes }) => setTranslation(bytes), () => setTranslation(0));
  const measureVoices = () => storedVoiceData().then(({ bytes }) => setVoiceBytes(bytes), () => setVoiceBytes(0));
  // Measured once, on opening: reading every file and saved word takes a while. A removal then only takes its own part
  // out (removePart).
  useEffect(() => {
    void spaceUse().then(setUse);
    void spaceParts().then(setKept);
    void measureTranslation();
    void measureVoices();
    void refreshFormTables();
    for (const { code } of LANGUAGES) if (analyserFor(code)) void refreshAnalyserDownloaded(code);
    for (const { code } of LANGUAGES) if (dictionarySize(code) > 0) void refreshDictionary(code);
  }, []);
  // Every download on the device, in every language, beside what else is kept: the list adds up to the total (Ane,
  // 18 Dec 2026: the language packs and voices were only listed under Privacy, so 669 MB showed as about 10 MB).
  const downloads: SpacePart[] = [...storedRows(translation, measureTranslation), ...voiceRows(voiceBytes, measureVoices)]
    .filter((row) => row.bytes > 0 && row.remove)
    .map((row) => ({ key: row.key, name: row.name, hint: 'If you remove it, you can download it again.', bytes: row.bytes, freeLabel: 'Remove', free: row.remove }));
  const measured = kept === null ? null : [...kept, ...downloads].sort((a, b) => b.bytes - a.bytes);
  const other = measured && use ? otherPart(use.usage, measured) : null;
  const parts = measured && [...measured, ...(other ? [other] : [])].filter((part) => !removal.isGoing(part.key));
  const noun = deviceNoun();
  const removePart = (part: SpacePart) =>
    removal.remove(part.key, async () => {
      const left = await freePart(part);
      setKept((now) => now && now.flatMap((one) => (one.key !== part.key ? [one] : left ? [left] : [])));
      const freed = part.bytes - (left?.bytes ?? 0);
      setUse((now) => now && { ...now, usage: Math.max(0, now.usage - freed) });
    });
  return (
    <CardSection title={`Space on this ${noun}`}>
      <div class="settings-row-block space-card">
        {use && <p class="settings-row-hint space-summary">{`HiLight uses ${sizeText(use.usage)} on this ${noun}. It has room for about ${sizeText(Math.max(0, use.quota - use.usage))} more.`}</p>}
        {nearlyFull(use) && <p class="space-warning">{`The space HiLight can use on this ${noun} is nearly full. Remove something below to make room, or HiLight may soon be unable to save your changes.`}</p>}
        {parts === null ? null : parts.length === 0 ? (
          <p class="settings-row-hint">HiLight has no books, notes or reading log saved yet.</p>
        ) : (
          <ul class="space-parts">
            {parts.map((part) => (
              <li key={part.key} class="space-part">
                <span class="space-part-text">
                  <span class="space-part-name">{part.name}</span>
                  <span class="settings-row-hint">{part.hint}</span>
                </span>
                <span class="space-part-size">{sizeText(part.bytes)}</span>
                {part.free && (
                  <RemoveButtons
                    label={`${part.freeLabel ?? 'Remove'}: ${part.name}`}
                    asking={removal.asking === part.key}
                    onAsk={() => removal.ask(part.key)}
                    onKeep={removal.keep}
                    onRemove={() => void removePart(part)}
                  >
                    {part.freeLabel ?? 'Remove'}
                  </RemoveButtons>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </CardSection>
  );
}

/**
 * Remove, on a line of its own under what it removes. Pressed once it asks: it turns red in its place, under the
 * finger, and Keep comes beside it, so that nothing moves (style guide 2.1).
 */
function RemoveButtons(props: {
  children: string;
  label: string;
  /** What the second press is called, where that differs. */
  confirmLabel?: string;
  asking: boolean;
  onAsk(): void;
  onKeep(): void;
  onRemove(): void;
}): JSX.Element {
  const { asking, label, confirmLabel = label } = props;
  return (
    <span class="space-part-actions">
      <SmallAction danger={asking} label={asking ? confirmLabel : label} onClick={asking ? props.onRemove : props.onAsk}>
        {props.children}
      </SmallAction>
      {asking && <SmallAction onClick={props.onKeep}>Keep</SmallAction>}
    </span>
  );
}

/**
 * Delete everything HiLight keeps on this device (R16 D3), after a question: it cannot be undone, so the question says
 * so, and the line under the button points to a backup first. HiLight then starts again as new.
 */
function DeleteEverythingCard(): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  return (
    <div class="card-section-card forget-card delete-everything-card">
      {confirming ? (
        <>
          <p class="settings-row-hint forget-question">Delete everything HiLight keeps on this device? This can’t be undone.</p>
          <SmallAction danger class="forget-button" onClick={whileWorking(() => import('../../../delete-everything').then((m) => m.askToDeleteEverything()))}>
            Yes, delete everything
          </SmallAction>
          <SmallAction class="forget-button" onClick={() => setConfirming(false)}>
            Cancel
          </SmallAction>
        </>
      ) : (
        <>
          <SmallAction danger class="forget-button" onClick={() => setConfirming(true)}>
            Delete everything
          </SmallAction>
          <p class="settings-row-hint forget-hint">This deletes your words, phrases, notes, books, reading places and settings on this device. Back up first if you may want your words and settings again.</p>
        </>
      )}
    </div>
  );
}

/** What leaves the device (one step in from Data): the drawing with what goes out, then what comes in and what stays. */
export function PrivacyPage(): JSX.Element {
  return (
    <div class="book-page-body">
      <WhereDataGoes controls />
      <MoreAboutEach />
      <BookSection title="Downloads">
        <Downloads />
      </BookSection>
      <BookSection title="Usage statistics">
        <UseRecord />
      </BookSection>
    </div>
  );
}

/** Data's first row draws where words go with three small line drawings (shared parts icon family, 1.6 stroke). */
const SMALL = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

function DeviceSmall(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" {...SMALL}>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.2" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}

function ArrowSmall(): JSX.Element {
  return (
    <svg width="16" height="12" viewBox="0 0 16 12" {...SMALL}>
      <path d="M1.5 6h12M10 2.5 13.5 6 10 9.5" />
    </svg>
  );
}

function GlobeSmall(): JSX.Element {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" {...SMALL}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.4 3.6 5.2 3.6 8.5s-1.2 6.1-3.6 8.5c-2.4-2.4-3.6-5.2-3.6-8.5s1.2-6.1 3.6-8.5z" />
    </svg>
  );
}

/**
 * The bar's colours: shades of the ink, from the darkest to the faintest. Violet, gold and teal were the levels' own
 * colours, so the bar read as words at levels (design check, 17 Dec; style guide 2.5, a colour means one thing).
 */
const STORAGE_COLOURS: Record<Stored['colour'], string> = {
  ink: 'color-mix(in srgb, var(--text) 88%, transparent)',
  dark: 'color-mix(in srgb, var(--text) 66%, transparent)',
  middle: 'color-mix(in srgb, var(--text) 46%, transparent)',
  light: 'color-mix(in srgb, var(--text) 30%, transparent)',
  faint: 'color-mix(in srgb, var(--text) 16%, transparent)',
};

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
  colour: 'ink' | 'dark' | 'middle' | 'light' | 'faint';
  /** A note instead of the size, for a download in progress or that failed. */
  note?: string;
  remove?: () => Promise<void> | void;
  /** For a download not on the device: get it (now, or with the next book in that language). */
  get?: () => void;
  /** The language whose data it is, for data of one language. */
  language?: string;
  /** Whether it works on this device or online: the row's phone or globe; null when it is not there at all. */
  where: 'device' | 'online' | null;
  /** Kept in the browser's cache, which the storage bar does not count: listed with its size, out of the bar. */
  cached?: boolean;
  /** Not a file (Listen, or translation that only links to Google): no size, never "Not on this device". */
  service?: boolean;
}

const MB = 1e6;
const GB = 1e9;

/** A size as a reader reads it, never split over two lines (a no-break space): "7 KB", "6.3 MB", "240 MB", "11 GB" (not
 * "10737 MB": design check, 17 Dec). */
export function sizeText(bytes: number): string {
  if (bytes < 0.1 * MB) return `${Math.max(1, Math.round(bytes / 1000))}\u00a0KB`;
  if (bytes >= GB) return bytes >= 10 * GB ? `${Math.round(bytes / GB)}\u00a0GB` : `${(bytes / GB).toFixed(1)}\u00a0GB`;
  return bytes >= 10 * MB ? `${Math.round(bytes / MB)}\u00a0MB` : `${(bytes / MB).toFixed(1)}\u00a0MB`;
}

/** The bar of what is stored, and a row per download; books and words are what the device's storage holds besides. */
function Downloads(): JSX.Element {
  const [translation, setTranslation] = useState<number | null>(null);
  const [usage, setUsage] = useState<number | null>(null);
  const removal = useRemoval();
  const [support, setSupport] = useState<TranslationSupport | null>(null);
  const [voices, setVoices] = useState<readonly SpeechSynthesisVoice[]>(() => (canSpeak() ? window.speechSynthesis.getVoices() : []));
  const [voiceBytes, setVoiceBytes] = useState(0);
  const refreshTranslation = () => translationDataOnDevice().then(({ bytes }) => setTranslation(bytes), () => setTranslation(0));
  const refreshVoices = () => storedVoiceData().then(({ bytes }) => setVoiceBytes(bytes), () => setVoiceBytes(0));
  useEffect(() => {
    void refreshTranslation();
    void refreshVoices();
    void refreshFormTables();
    for (const { code } of LANGUAGES) if (analyserFor(code)) void refreshAnalyserDownloaded(code);
    for (const { code } of LANGUAGES) if (dictionarySize(code) > 0) void refreshDictionary(code);
    void navigator.storage?.estimate?.().then(({ usage: used }) => setUsage(used ?? null), () => setUsage(null));
    if (!canSpeak()) return;
    // Browsers list their voices late (Chrome after "voiceschanged").
    const listVoices = () => setVoices(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener?.('voiceschanged', listVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', listVoices);
  }, []);
  useEffect(() => {
    const from = language.value;
    void translationSupport(from, targetLanguage(from)).then(setSupport, () => setSupport('none'));
  }, [language.value]);

  // A download not on the device is listed for the language being read only: the others would be a long list of languages.
  const listed = [...storedRows(translation, refreshTranslation), ...voiceRows(voiceBytes, refreshVoices), ...languageRows(language.value, support, voices)].filter(
    (row) => (row.bytes > 0 && !row.cached) || !row.language || row.language === language.value,
  );
  const goingBytes = listed.reduce((sum, row) => sum + (removal.isGoing(row.key) ? row.bytes : 0), 0);
  const rows = listed.map((row) => (removal.isGoing(row.key) ? { ...row, bytes: 0, get: undefined } : row));
  const stored = rows.filter((row) => !row.cached && !row.service);
  const downloads = stored.reduce((sum, row) => sum + row.bytes, 0);
  const books: Stored = { key: 'books', name: 'Your books and words', bytes: Math.max(0, (usage ?? 0) - goingBytes - downloads), colour: 'faint', where: 'device' };
  const inBar = usage === null ? stored : [...stored, books];
  const all = usage === null ? rows : [...rows, books];
  const total = inBar.reduce((sum, row) => sum + row.bytes, 0);
  const manifest = formTablesManifest.value;

  const removeRow = (row: Stored) =>
    removal.remove(row.key, async () => {
      await row.remove?.();
      setUsage((now) => now && Math.max(0, now - row.bytes));
    });

  return (
    <>
      {total > 0 && (
        <>
          <div class="storage-bar" aria-hidden="true">
            {inBar
              .filter((row) => row.bytes > 0)
              .map((row) => (
                <span key={row.key} style={{ width: `${(row.bytes / total) * 100}%`, background: STORAGE_COLOURS[row.colour] }} />
              ))}
          </div>
          <p class="try-hint">{sizeText(total)} stored on this {deviceNoun()}</p>
        </>
      )}
      <ul class="space-parts">
        {all.map((row) => {
          const missing = row.bytes === 0 && row.key !== 'books' && !row.service;
          return (
            <li key={row.key} class={'space-part' + (missing ? ' space-part-missing' : '')}>
              {/* A row outside the bar (kept by the browser, or not a file) has an outlined dot. */}
              <span
                class={'storage-dot' + (row.cached || row.service ? ' storage-dot-out' : '')}
                style={row.cached || row.service ? { borderColor: STORAGE_COLOURS[row.colour] } : { background: STORAGE_COLOURS[row.colour] }}
                aria-hidden="true"
              />
              <span class="space-part-text">
                <span class="space-part-name">{row.name}</span>
                {(row.note || missing) && <span class="settings-row-hint">{row.note ?? `Not on this ${deviceNoun()}`}</span>}
              </span>
              <WhereIcon where={row.where} />
              {!(row.note || missing || row.service) && <span class="space-part-size">{sizeText(row.bytes)}</span>}
              {row.remove && !missing ? (
                <RemoveButtons
                  label={`Remove ${row.name}`}
                  confirmLabel={`Remove ${row.name} for now`}
                  asking={removal.asking === row.key}
                  onAsk={() => removal.ask(row.key)}
                  onKeep={removal.keep}
                  onRemove={() => void removeRow(row)}
                >
                  Remove
                </RemoveButtons>
              ) : row.get ? (
                <span class="space-part-actions">
                  <SmallAction label={`Download ${row.name}`} onClick={row.get}>
                    Download
                  </SmallAction>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <LiveRegion text={removal.asking ? `Remove ${all.find((r) => r.key === removal.asking)?.name ?? ''}? ${removal.asking === 'translation' ? 'HiLight downloads it again the next time you translate a sentence.' : 'You can download it again here later.'}` : null} />
      {manifest && <Sources />}
    </>
  );
}

/** The downloads this build knows: translation for sentences, each language's word data and word forms. */
/** HiLight's own voices for reading aloud, once one is on the device: they are kept, and can be removed, together. */
function voiceRows(bytes: number, afterRemoved: () => Promise<void>): Stored[] {
  if (bytes === 0) return [];
  const remove = async () => {
    await removeVoices();
    await afterRemoved();
  };
  return [{ key: 'voices', name: 'Voices for reading aloud', bytes, colour: 'light', where: 'device', remove }];
}

function storedRows(translation: number | null, afterTranslationRemoved: () => Promise<void>): Stored[] {
  const rows: Stored[] = [];
  if (translation !== null && (translation > 0 || modelBase())) {
    rows.push({
      key: 'translation',
      name: 'Translation for sentences',
      bytes: translation,
      colour: 'ink',
      where: 'device',
      note: translation === 0 ? 'HiLight downloads it the first time you translate a sentence.' : undefined,
      remove: async () => {
        await removeTranslationData();
        await afterTranslationRemoved();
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
      name: `${languageName(code)} language pack`,
      bytes: onDevice ? info.sizeMb * MB : 0,
      colour: 'dark',
      where: 'device',
      note: state.kind === 'loading' ? `Downloading ${percentText(state.progress)}` : state.kind === 'failed' ? 'Could not load it. Press Download to try again.' : undefined,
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
      colour: 'middle',
      where: 'device',
      note: load === 'loading' ? `Downloading (${sizeText(size)})` : bytes === 0 && formTablesEnabled(code) ? `HiLight downloads it when you open a book in ${languageName(code)}.` : undefined,
      remove: async () => {
        setFormTablesEnabled(code, false, reader.book.value ? language.value : undefined);
        await removeFormTableData(code);
      },
      get: formTablesEnabled(code) ? undefined : () => setFormTablesEnabled(code, true, reader.book.value ? language.value : undefined),
    });
  }
  for (const code of Object.keys(dictionaryBytes.value)) {
    const row = dictionaryRow(code);
    if (row) rows.push(row);
  }
  return rows;
}

/** Why a dictionary download stopped, said under its Download button. */
function dictionaryFailed(reason: 'offline' | 'no-room' | 'failed', code: string): string {
  if (reason === 'offline') return 'This device is offline. Connect to the internet and press Download again.';
  if (reason === 'no-room') return 'There is not enough room on this device. Remove other downloads and press Download again.';
  return `Could not download the ${languageName(code)} dictionary. Press Download to try again.`;
}

/** The language's dictionary for looking words up offline (offline-dictionaries.ts): downloaded only when asked. */
function dictionaryRow(code: string): Stored | null {
  const size = dictionarySize(code);
  const bytes = dictionaryBytes.value[code] ?? 0;
  if (size === 0 && bytes === 0) return null;
  const load = dictionaryLoads.value[code];
  return {
    key: `dictionary-${code}`,
    language: code,
    name: `${languageName(code)} dictionary`,
    bytes,
    colour: 'light',
    where: 'device',
    note:
      load?.kind === 'loading'
        ? `Downloading: ${percentText(load.progress)}`
        : load?.kind === 'failed'
          ? dictionaryFailed(load.reason, code)
          : bytes === 0
            ? `For looking up words when you are offline (${sizeText(size)})`
            : undefined,
    remove: () => dropDictionary(code),
    get: load?.kind === 'loading' ? undefined : () => void getDictionary(code),
  };
}

/** The smaller word lists HiLight fetches for some languages, with what each is for (tools/language-files.mjs). */
const WORD_LISTS: Record<string, string> = { zh: 'Chinese word list', th: 'Thai word list' };

/**
 * The rest of what the language being read uses (Ane, 8 Dec 2026, option A): its smaller files, kept by the
 * browser, and the two things that may work online: translation, where this device has no translator for the
 * language and only a link to Google Translate is left, and Listen, where the browser's only voice is online.
 */
function languageRows(code: string, support: TranslationSupport | null, voices: readonly SpeechSynthesisVoice[]): Stored[] {
  const name = languageName(code);
  const rows: Stored[] = [];
  const families = (languageFiles.families as Record<string, number>)[code];
  if (families && FAMILY_LANGUAGES.includes(code)) rows.push({ key: `families-${code}`, language: code, name: `${name} word families`, bytes: families, colour: 'middle', where: 'device', cached: true });
  const words = (languageFiles.words as Record<string, number>)[code];
  if (words && WORD_LISTS[code]) rows.push({ key: `words-${code}`, language: code, name: WORD_LISTS[code], bytes: words, colour: 'dark', where: 'device', cached: true });
  if (support === 'none') {
    rows.push({ key: `translate-${code}`, language: code, name: `Translation of ${name} sentences`, note: 'A link to Google Translate', bytes: 0, colour: 'ink', where: 'online', service: true });
  }
  if (builtInVoice(code) && usesBuiltIn(code)) {
    rows.push({ key: `listen-${code}`, language: code, name: 'Listen', note: `${ENGINE_NAMES[builtInVoice(code)!.engine]} ${name} voice`, bytes: 0, colour: 'faint', where: 'device', service: true });
  } else if (canSpeak()) {
    const voice = listenVoice(code, voices);
    rows.push({
      key: `listen-${code}`,
      language: code,
      name: 'Listen',
      note: voice ? (voice.localService ? `${voice.name}, a voice on this ${deviceNoun()}` : `${voice.name}, an online voice`) : `No ${name} voice on this ${deviceNoun()}`,
      bytes: 0,
      colour: 'faint',
      where: voice ? (voice.localService ? 'device' : 'online') : null,
      service: true,
    });
  }
  return rows;
}

/** A row's phone or globe: whether that part works on this device or online. */
function WhereIcon({ where }: { where: Stored['where'] }): JSX.Element {
  if (!where) return <span class="storage-where" />;
  const label = where === 'device' ? `Works on this ${deviceNoun()}` : 'Works online';
  return (
    <span class="storage-where" role="img" aria-label={label} title={label}>
      {where === 'device' ? <DeviceSmall /> : <GlobeSmall />}
    </span>
  );
}

/** Where the word forms come from and their licences, as the licences ask. */
function Sources(): JSX.Element | null {
  const manifest = formTablesManifest.value;
  if (!manifest) return null;
  const files = Object.values(manifest.languages).flatMap(({ files }) => files);
  return (
    <details class="data-sources">
      <summary>
        Sources and licences
        <Icon name="chevron-down" class="fold-chevron" />
      </summary>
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
        <a class="btn-secondary btn-small link-button" href={`${import.meta.env.BASE_URL}forms/${manifest.notice}`} target="_blank" rel="noopener noreferrer">
          Full notice
        </a>
      </p>
    </details>
  );
}

/**
 * "More about each" (story GT7): the full wording about each outside service, opened on purpose, so in ink at body
 * size. It was the separate Privacy window, which this page replaces (story DD8). Keep it true with the cards above.
 */
function MoreAboutEach(): JSX.Element {
  return (
    <details class="data-sources data-more">
      <summary>
        More about each service
        <Icon name="chevron-down" class="fold-chevron" />
      </summary>
      <p>
        Wiktionary is run by the Wikimedia Foundation. It sees the word and your internet address, as any website you visit would (
        <a href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy" target="_blank" rel="noopener noreferrer">
          Wikimedia's privacy policy
        </a>
        ). With your own dictionary, the word goes to that address instead.
      </p>
      <p>{`Looking words up ahead of time sends the dictionary the new words on the page you are reading, a few at a time${wifiHint()}`}</p>
      <p>
        When Share anonymous usage data is on, HiLight tells{' '}
        <a href="https://www.goatcounter.com/" target="_blank" rel="noopener noreferrer">
          GoatCounter
        </a>{' '}
        once a day that it was opened, so that HiLight’s maker can see whether anyone uses it. That is all HiLight sends: not who you are,
        what you read, your words, settings, screen or the page that linked here. GoatCounter does not keep your internet address. Nothing
        is sent when your browser asks sites not to track you.
      </p>
      <p>
        {`Listen uses a voice on this ${deviceNoun()} when there is one. Where the browser only has an online voice, as Chrome has on some computers, the word goes to the company that runs that voice. The Downloads list shows which voice is used.`}
      </p>
      <p>HiLight itself, its font and its language packs come from GitHub Pages, where the app is published. GitHub sees that your device downloaded them, not what you read.</p>
      <p>
        {`HiLight translates sentences and phrases on this ${deviceNoun()} when it can. When it can’t, it shows a link to Google Translate, and nothing goes to Google unless you follow the link.`}
      </p>
    </details>
  );
}


/**
 * Setting words back to Unknown (story VT11), moved here from Vocabulary's More menu: the open book's words, or every
 * saved word in the language after a question. Either can be undone in the message under the row.
 */
function ForgetCard(): JSX.Element {
  const [asking, setAsking] = useState<'book' | 'all' | null>(null);
  const lang = language.value;
  // Read so that the counts and buttons follow every change of level.
  void vocabularyVersion.value;
  const book = reader.book.value;
  // The book is read now if it is not yet, so that its button is never grey only because of that (interviews about this page, 25 Dec 2026).
  const read = useBookScan(true, book, lang, bookSplitting.value)?.index ?? null;
  const all: WordsToForget = { language: lang };
  const inBook: WordsToForget | null = book && read && { language: lang, inBook: { book, words: read.words } };
  const languageCount = savedWordCount(lang, levels.value).total;
  const name = languageName(lang);
  const forget = (what: WordsToForget) => {
    setAsking(null);
    void forgetWords(what);
  };
  return (
    <div class="card-section-card forget-card">
      {asking === 'book' && book ? (
        <ForgetQuestion
          count={inBook && countToForget(inBook)}
          where={`in “${titleOf(book)}”`}
          detail={`A word has the same level in every book, so they are set to Unknown in your other ${name} books too.`}
          onKeep={() => setAsking(null)}
          onForget={() => inBook && forget(inBook)}
        />
      ) : asking === 'all' ? (
        <ForgetQuestion count={languageCount} where={`in ${name}`} onKeep={() => setAsking(null)} onForget={() => forget(all)} />
      ) : (
        <>
          {book && (
            <SmallAction danger class="forget-button" disabled={languageCount === 0} onClick={() => setAsking('book')}>
              Set words in this book to Unknown
            </SmallAction>
          )}
          <SmallAction danger class="forget-button" disabled={languageCount === 0} onClick={() => setAsking('all')}>
            {`Set all my ${name} words to Unknown`}
          </SmallAction>
          <p class="settings-row-hint forget-hint">Your books and notes stay.</p>
        </>
      )}
      <PlacedMessage place="data" itemKey={FORGET_ROW.key} class="data-row-message" />
    </div>
  );
}

/** What a reset would change, what stays and how to undo it, asked before anything changes. `count` is null while the book is being read. */
function ForgetQuestion(props: { count: number | null; where: string; detail?: string; onKeep(): void; onForget(): void }): JSX.Element {
  const { count, where, detail } = props;
  const words = count === 1 ? 'word' : 'words';
  return (
    <>
      <p class="forget-question" role="status">
        {count === null ? 'Counting the words in this book…' : count === 0 ? `You have no words with a level ${where}.` : `Set ${formatCount(count)} ${words} ${where} back to Unknown?`}
      </p>
      {count !== 0 && <p class="settings-row-hint">{`${detail ? `${detail} ` : ''}Your books and notes stay. You can undo this for ${KEEP_CHANGES_DAYS} days: press Backups, and look under Recent changes.`}</p>}
      <SmallAction class="forget-button" onClick={props.onKeep}>
        Keep my words
      </SmallAction>
      {count !== 0 && (
        <SmallAction danger class="forget-button" disabled={count === null} onClick={props.onForget}>
          {count === null ? 'Set to Unknown' : `Set ${formatCount(count)} ${words} to Unknown`}
        </SmallAction>
      )}
    </>
  );
}

function UseRecord(): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  void useRecordVersion.value;
  const kept = hasUseRecord();
  return (
    <>
      <TickRow
        label="Keep usage statistics"
        hint="Counts how you use HiLight, on this device only. To see the counts, save them as a file."
        checked={useRecordOn.value}
        onChange={(on) => {
          setUseRecord(on);
          setConfirming(false);
        }}
      />
      <p class="try-actions" role="status">
        {confirming ? (
          <>
            Delete all your usage statistics? This can't be undone.{' '}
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
              {saved !== null && `Your statistics are in the file ${saved}. `}
              <SmallAction onClick={() => setSaved(downloadUseRecord())}>Save as a file</SmallAction> <SmallAction onClick={() => setConfirming(true)}>Delete the statistics</SmallAction>
            </>
          )
        )}
      </p>
    </>
  );
}
