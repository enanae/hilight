/**
 * Your data (story S8): a small line drawing of where data goes, then three
 * flat sections. Goes out: the dictionary and fetching ahead, as pill values
 * on their rows (the same settings as on the Language sentence), and the
 * visit count's switch. Comes in: a
 * bar of what is stored on this device and one row per download with its
 * size and Remove; a download not on the device is a dashed row with Get.
 * Stays here: what never leaves the device, and the use record's switch.
 */
import { PlacedMessage } from '../PlacedMessage';
import { percentText } from '../../percent';
import { Icon } from '../Icon';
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
import { browserAsksNotToTrack, setVisitCount, visitCountOn } from '../../visit-count';
import { LiveRegion } from '../LiveRegion';
import { openBookWords } from '../../book-words';
import { showUndo, vocabularyVersion } from '../../state';
import { formatCount } from '../../format';
import { undoSet, vocabulary } from '../../../vocab/vocabulary';
import { forgetChange, recordChange, rowLevels } from '../../../vocab/changes';
import { titleOf } from '../../book-titles';
import { openCopies } from '../../copies';
import { UNKNOWN, type Level } from '../../../types';
import { DictionaryPill, FetchAheadPill, usesOwnDictionary } from './DictionaryChoices';
import { BookSection, BookSwitch, CardSection, SmallAction } from './parts';
import type { SettingsPage } from '../../settings-book';
import { wifiHint } from './DictionaryChoices';

export function DataPage({ onGo }: { onGo(page: SettingsPage): void }): JSX.Element {
  const dictionary = usesOwnDictionary(language.value) ? 'your dictionary' : 'Wiktionary';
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
              {`Words you look up go to ${dictionary}`}
            </span>
            <span class="data-goes-line data-goes-stays">
              <span class="data-goes-pic" aria-hidden="true">
                <DeviceSmall />
              </span>
              {`Nothing else leaves this ${deviceNoun()}`}
            </span>
          </span>
          <Icon name="chevron-right" class="row-go" />
        </button>
      </div>
      <CardSection title="Your words">
        <div class="settings-row-block">
          <p class="settings-row-hint">A file with every level you gave, to keep or to move to another device.</p>
          <div class="settings-row-actions">
            <SmallAction onClick={() => void import('../../backup').then((m) => m.saveCopy({ place: 'data', key: 'copy' }))}>
              <Icon name="share" size={18} />
              Save a copy
            </SmallAction>
            <SmallAction onClick={openCopies}>Copies of your words</SmallAction>
          </div>
          <PlacedMessage place="data" itemKey="copy" class="data-row-message" />
        </div>
      </CardSection>
      <ForgetCard />
    </div>
  );
}

/** What leaves the device (one step in from Data): the drawing, then what goes out, what comes in and what stays. */
export function PrivacyPage(): JSX.Element {
  return (
    <div class="book-page-body">
      <WhereDataGoes />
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
              Look up words ahead of time
              <span class="try-hint">{`Sends the dictionary the new words on the page you are reading, a few at a time${wifiHint()}`}</span>
            </span>
            <FetchAheadPill />
          </div>
        </div>
        <VisitCountSwitch />
        <p class="try-hint">Nothing else goes out, and nobody else gets anything: no account, no cookies, no ads, no trackers.</p>
        <GoesOutDetails />
      </BookSection>
      <BookSection title="Comes in">
        <Downloads />
      </BookSection>
      <BookSection title="Stays here">
        <p class="try-hint">{`Your books, words, levels and corrections never leave this ${deviceNoun()}.`}</p>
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

/** The drawing of where data goes, as it is now: for Help's colophon too. */
export function WhereDataGoes(): JSX.Element {
  return <DataDrawing ownDictionary={usesOwnDictionary(language.value)} counted={visitCounted()} />;
}

/** Whether this device's visits are counted: the reader's switch, unless the browser asks sites not to track it. */
function visitCounted(): boolean {
  return visitCountOn.value && !browserAsksNotToTrack();
}

/** The visit count's switch, with what it sends; when the browser asks not to be tracked, the switch says it has no effect. */
function VisitCountSwitch(): JSX.Element {
  const hint = browserAsksNotToTrack()
    ? 'Your browser asks sites not to track it, so nothing is sent'
    : 'Once a day, tells HiLight that someone opened it. Nothing about you, your books or your words';
  return <BookSwitch label="Count my visit" hint={hint} checked={visitCountOn.value} onChange={setVisitCount} />;
}

/** Where the reader's device sits in the drawing, and the rows the arrows run along. */
interface DeviceShape {
  /** The device's left and right edges: arrows end just before the one and start just after the other. */
  left: number;
  right: number;
  /** The rows of the two arrows coming in from the left: downloads, then books. */
  inRows: [number, number];
  /** The rows of the three lines going out on the right: dictionary, HiLight, others. */
  outRows: [number, number, number];
  /** The baseline of "This phone" (or tablet, or computer) under the device. */
  nameRow: number;
}

/**
 * The phone is the mockup's (settings round 8): every arrow starts or ends at
 * its edge. The tablet and the computer keep that, with their own sizes.
 */
const DEVICE_SHAPES: Record<ReturnType<typeof deviceNoun>, DeviceShape> = {
  phone: { left: 142, right: 186, inRows: [48, 94], outRows: [36, 76, 110], nameRow: 132 },
  tablet: { left: 134, right: 194, inRows: [48, 94], outRows: [36, 72, 104], nameRow: 132 },
  computer: { left: 122, right: 206, inRows: [40, 82], outRows: [26, 62, 96], nameRow: 132 },
};

/** Where the arrows coming in start: clear of "that you open" beside them. */
const IN_FROM = 86;

/** The reader's device: a phone upright, a tablet wider, a computer as a screen on a stand. */
function DevicePicture({ noun }: { noun: ReturnType<typeof deviceNoun> }): JSX.Element {
  if (noun === 'phone') {
    return (
      <>
        <rect class="data-drawing-device" x="142" y="18" width="44" height="96" rx="9" />
        <path class="data-drawing-line" d="M158 25h12" />
      </>
    );
  }
  if (noun === 'tablet') return <rect class="data-drawing-device" x="134" y="22" width="60" height="88" rx="7" />;
  return (
    <>
      <rect class="data-drawing-device" x="122" y="12" width="84" height="88" rx="4" />
      <path class="data-drawing-line" d="M164 100v10M148 110h32" />
    </>
  );
}

/** A filled arrowhead with its tip at (x, y), pointing right. */
function ArrowHead({ x, y }: { x: number; y: number }): JSX.Element {
  return <path class="data-drawing-head" d={`M${x} ${y}l-7 -4v8z`} />;
}

/** A line that ends in a cross at x 246 to 254: nothing goes there. */
function Blocked({ from, y }: { from: number; y: number }): JSX.Element {
  return (
    <>
      <path class="data-drawing-dash" d={`M${from} ${y}H246`} />
      <path class="data-drawing-cross" d={`M246 ${y - 5}l8 10M254 ${y - 5}l-8 10`} />
    </>
  );
}

/** A thing's name and, under it, what it gets. */
function Label({ x, y, name, note }: { x: number; y: number; name: string; note: string }): JSX.Element {
  return (
    <>
      <text x={x} y={y} class="data-drawing-name">
        {name}
      </text>
      <text x={x} y={y + 14}>
        {note}
      </text>
    </>
  );
}

/**
 * In from the left: downloads and books, into this device. Out on the right:
 * a solid arrow to the dictionary; to HiLight, a solid arrow for the visit
 * count when it is sent, else a dashed line ending in a cross; a dashed line
 * ending in a cross to others. Drawn as the mockup draws it (settings round 8).
 */
function DataDrawing({ ownDictionary, counted }: { ownDictionary: boolean; counted: boolean }): JSX.Element {
  const noun = deviceNoun();
  const { left, right, inRows, outRows, nameRow } = DEVICE_SHAPES[noun];
  const inTip = left - 3;
  const outStart = right + 6;
  const [dictionary, hilight, others] = outRows;
  return (
    <figure class="data-drawing">
      <svg viewBox="0 0 328 136" role="img" aria-labelledby="data-drawing-caption">
        <DevicePicture noun={noun} />
        {inRows.map((y) => (
          <g key={y}>
            <path class="data-drawing-line" d={`M${IN_FROM} ${y}H${inTip - 7}`} />
            <ArrowHead x={inTip} y={y} />
          </g>
        ))}
        <path class="data-drawing-line" d={`M${outStart} ${dictionary}H244`} />
        <ArrowHead x={251} y={dictionary} />
        {counted ? (
          <>
            <path class="data-drawing-line" d={`M${outStart} ${hilight}H244`} />
            <ArrowHead x={251} y={hilight} />
          </>
        ) : (
          <Blocked from={outStart} y={hilight} />
        )}
        <Blocked from={outStart} y={others} />
        <g class="data-drawing-text">
          <Label x={0} y={inRows[0] - 4} name="Downloads" note="once, by you" />
          <Label x={0} y={inRows[1] - 4} name="Books" note="that you open" />
          <text x={(left + right) / 2} y={nameRow} text-anchor="middle">{`This ${noun}`}</text>
          <Label x={258} y={dictionary - 2} name={ownDictionary ? 'Your dictionary' : 'Dictionary'} note="words only" />
          <Label x={counted ? 258 : 262} y={hilight - 2} name="HiLight" note={counted ? 'visit count' : 'nothing'} />
          <Label x={262} y={others - 2} name="Others" note="nothing" />
        </g>
      </svg>
      <figcaption id="data-drawing-caption" class="visually-hidden">
        {`Downloads, once by you, and the books you open come into this ${noun}. The words you look up go out, to the dictionary. ${
          counted ? 'HiLight gets a count of visits, once a day. Others get nothing.' : 'HiLight and others get nothing.'
        }`}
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
      name: `${languageName(code)} language pack`,
      bytes: onDevice ? info.sizeMb * MB : 0,
      colour: 'teal',
      note: state.kind === 'loading' ? `Downloading ${percentText(state.progress)}` : state.kind === 'failed' ? 'Could not be loaded' : undefined,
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
 * The rest of what goes out, in plain words: what the dictionary's owner sees, translations, and where the app
 * itself comes from. It was the separate Privacy window, which this page replaces (story DD8). Keep it true: every
 * request the app makes is said here or in the rows above (src/dictionary/wiktionary-client.ts, the custom
 * dictionary, the app's own files, the Google Translate link of translator.ts).
 */
function GoesOutDetails(): JSX.Element {
  return (
    <details class="data-sources">
      <summary>
        More about what goes out
        <Icon name="chevron-down" class="fold-chevron" />
      </summary>
      <p class="try-hint">
        Wiktionary is run by the Wikimedia Foundation. It sees the word and your internet address, as any website you visit would (
        <a href="https://foundation.wikimedia.org/wiki/Policy:Privacy_policy" target="_blank" rel="noopener noreferrer">
          Wikimedia's privacy policy
        </a>
        ). With your own dictionary, the word goes to that address instead.
      </p>
      <p class="try-hint">
        {`Sentences and phrases you translate are translated on this ${deviceNoun()} where it can. Where it can't, HiLight shows a link to Google Translate, and nothing goes to Google unless you follow it.`}
      </p>
      <p class="try-hint">
        Count my visit tells{' '}
        <a href="https://www.goatcounter.com/" target="_blank" rel="noopener noreferrer">
          GoatCounter
        </a>{' '}
        once a day that HiLight was opened, so I can see whether anyone uses it. That is all it sends: not who you are, what you read,
        your words, settings, screen or the page that linked here. GoatCounter does not keep your internet address. Nothing is sent when
        your browser asks sites not to track it.
      </p>
      <p class="try-hint">HiLight itself, its font and its language packs come from GitHub Pages, where the app is published. GitHub sees that your device downloaded them, not what you read.</p>
    </details>
  );
}

const FORGET_ROW = { place: 'data', key: 'forget' } as const;

/**
 * Setting words back to Unknown (story VT11), moved here from Vocabulary's More menu: the open book's words, or every
 * saved word in the language after a question. Either can be undone in the message under the row.
 */
function ForgetCard(): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const lang = language.value;
  // Read so that the counts and buttons follow every change of level.
  void vocabularyVersion.value;
  const bookWords = openBookWords();
  const saved = vocabulary.saved(lang).length;
  const forget = async (inBook: ReadonlySet<string> | null) => {
    setConfirming(false);
    const entries = vocabulary
      .saved(lang)
      .filter((w) => !inBook || inBook.has(w.word))
      .map((w) => ({ word: w.word, level: UNKNOWN as Level }));
    const previous = await vocabulary.set(lang, entries);
    const n = previous.length;
    if (n === 0) return;
    // Kept in Changes too, where it can be undone for 30 days (story KW4).
    const book = inBook ? reader.book.value : null;
    const recorded = recordChange(lang, { kind: 'forget', ...(book && { book: titleOf(book) }) }, previous, rowLevels(vocabulary.saved(lang)));
    const undo = undoSet(vocabulary, lang, previous);
    showUndo(`Set ${formatCount(n)} ${n === 1 ? 'word' : 'words'}${inBook ? ' in this book' : ''} back to Unknown`, async () => {
      const back = await undo();
      const id = await recorded;
      if (id) await forgetChange(id);
      return back;
    }, FORGET_ROW);
  };
  return (
    <div class="card-section-card forget-card">
      {confirming ? (
        <>
          <p class="settings-row-hint forget-question">{`Set all ${formatCount(saved)} ${languageName(lang)} words back to Unknown?`}</p>
          <SmallAction danger class="forget-button" onClick={() => void forget(null)}>
            Yes, forget
          </SmallAction>
          <SmallAction class="forget-button" onClick={() => setConfirming(false)}>
            Cancel
          </SmallAction>
        </>
      ) : (
        <>
          {reader.book.value && (
            <SmallAction danger class="forget-button" disabled={!bookWords || saved === 0} onClick={() => bookWords && void forget(new Set(bookWords.keys()))}>
              Forget this book’s words
            </SmallAction>
          )}
          <SmallAction danger class="forget-button" disabled={saved === 0} onClick={() => setConfirming(true)}>
            Forget all my words
          </SmallAction>
          <p class="settings-row-hint forget-hint">Sets them back to Unknown. Your books stay.</p>
        </>
      )}
      <PlacedMessage place="data" itemKey={FORGET_ROW.key} class="data-row-message" />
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
        label="Keep usage statistics"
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
              <SmallAction onClick={() => setSaved(downloadUseRecord())}>Save as a file</SmallAction> <SmallAction onClick={() => setConfirming(true)}>Delete the statistics</SmallAction>
            </>
          )
        )}
      </p>
    </>
  );
}
