/**
 * Storage (one step in from Settings' Data tab): how much HiLight keeps on the device and how much more fits, what is
 * downloaded for reading offline, the books, and what cannot be removed by itself, which has a page of its own.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { deviceNoun } from '../../../device-kind';
import { savedWordCount } from '../../../vocab/word-count';
import { vocabulary } from '../../../vocab/vocabulary';
import { formTablesManifest } from '../../form-tables';
import { formatCount } from '../../format';
import type { SettingsPage } from '../../settings-book';
import { sizeText } from '../../size-text';
import { nearlyFull, roomText, type SpacePart } from '../../space';
import { language, languageName, levels, messageAt, sayInPlace } from '../../state';
import { Icon } from '../Icon';
import { LiveRegion } from '../LiveRegion';
import { PlacedMessage } from '../PlacedMessage';
import { CardSection, FactRow, SmallAction } from './parts';
import { RemoveButtons } from './RemoveButtons';
import { allDownloads, bytesOf, keptBooks, keptFiles, measureStorage, removeDownload, removePart, spaceWith } from './storage-use';
import type { Download } from './stored-downloads';
import { useRemoval, type Removal } from './use-removal';

/** The key under which "Remove all" asks, beside the keys of the rows. */
const ALL_DOWNLOADS = 'all-downloads';

export function StoragePage({ onGo }: { onGo(page: SettingsPage): void }): JSX.Element {
  useEffect(() => void measureStorage(), []);
  // Shown all at once: rows that came as each was measured pushed the ones below from under the finger.
  if (keptFiles.value === null) {
    return (
      <div class="book-page-body settings-rows">
        <div class="card-section-card">
          <p class="storage-none" role="status">{`Measuring what HiLight keeps on this ${deviceNoun()}…`}</p>
        </div>
      </div>
    );
  }
  return <Stored onGo={onGo} files={keptFiles.value} />;
}

function Stored({ onGo, files }: { onGo(page: SettingsPage): void; files: readonly SpacePart[] }): JSX.Element {
  const removal = useRemoval();
  const { here, elsewhere, remove } = useDownloadList(removal);
  const books = keptBooks.value?.filter((book) => !removal.isGoing(book.key)) ?? null;
  const noun = deviceNoun();
  return (
    <div class="book-page-body settings-rows">
      <SpaceCard downloads={bytesOf([...here, ...elsewhere])} books={bytesOf(books ?? [])} files={bytesOf(files)} />
      <CardSection title="Downloads for reading offline">
        {here.length === 0 && <p class="storage-none">{`There are no downloads on this ${noun}.`}</p>}
        {here.map((download) => (
          <DownloadRow key={download.key} download={download} removal={removal} onRemove={() => remove([download])} />
        ))}
        <RemoveAll downloads={here.filter((download) => download.bytes > 0)} removal={removal} onRemove={remove} />
      </CardSection>
      <Books books={books} removal={removal} />
      <div class="card-section-card">
        <FactRow label="HiLight and your words" hint="You cannot remove these one by one" value={sizeText(bytesOf(files))} onClick={() => onGo('kept-files')} />
      </div>
      {elsewhere.length > 0 && (
        <CardSection title={`Downloads that are not on this ${noun}`}>
          {elsewhere.map((download) => (
            <DownloadRow key={download.key} download={download} removal={removal} onRemove={() => remove([download])} />
          ))}
        </CardSection>
      )}
      <Sources />
    </div>
  );
}

// ─── The total ────────────────────────────────────────────────────────

/** Shades of the ink: violet, gold and teal are the levels' own colours (style guide 2.5, a colour means one thing). */
const shade = (percent: number): string => `color-mix(in srgb, var(--text) ${percent}%, transparent)`;

function SpaceCard({ downloads, books, files }: { downloads: number; books: number; files: number }): JSX.Element {
  const parts = [
    { name: 'Downloads', bytes: downloads, colour: shade(48) },
    { name: 'Books', bytes: books, colour: shade(80) },
    { name: 'HiLight', bytes: files, colour: shade(18) },
  ];
  const use = spaceWith(bytesOf(parts));
  return (
    <div class="card-section-card">
      <div class="settings-row-block space-card">
        <p class="space-summary">
          HiLight uses <b>{sizeText(bytesOf(parts))}</b>
        </p>
        <div class="storage-bar" aria-hidden="true">
          {parts.map(({ name, bytes, colour }) => bytes > 0 && <span key={name} style={{ flexGrow: bytes, background: colour }} />)}
        </div>
        <p class="storage-key">
          {parts.map(({ name, bytes, colour }) => (
            <span key={name}>
              <i style={{ background: colour }} />
              {`${name} ${bytes > 0 ? sizeText(bytes) : '0\u00a0MB'}`}
            </span>
          ))}
        </p>
        {nearlyFull(use) ? (
          <p class="space-warning">{`The space HiLight can use on this ${deviceNoun()} is nearly full. Remove something below to make room, or HiLight may soon be unable to save your changes.`}</p>
        ) : (
          use && <p class="settings-row-hint">{roomText(use)}</p>
        )}
      </div>
    </div>
  );
}

// ─── Rows that can be removed ─────────────────────────────────────────

/** Something kept on the device: its name, a line under it, its size, and what can be done, on a line of its own. */
function StoredRow({ name, hint, size, children }: { name: string; hint: ComponentChildren; size?: number; children: ComponentChildren }): JSX.Element {
  return (
    <div class="settings-row fact-row stored-row">
      <span class="fact-row-label">{name}</span>
      {size !== undefined && size > 0 && <span class="fact-row-value">{sizeText(size)}</span>}
      {hint}
      {children}
    </div>
  );
}

/** The line under a name, and what it says instead while Remove asks: both take their room, so that nothing moves. */
function HintOrQuestion({ hint, question, asking }: { hint: string; question: string; asking: boolean }): JSX.Element {
  return (
    <span class="settings-row-hint hint-or-question">
      <span aria-hidden={asking} class={asking ? 'not-now' : undefined}>
        {hint}
      </span>
      <span aria-hidden={!asking} class={asking ? undefined : 'not-now'}>
        {question}
      </span>
      <LiveRegion text={asking ? question : null} />
    </span>
  );
}

function DownloadRow({ download, removal, onRemove }: { download: Download; removal: Removal; onRemove(): void }): JSX.Element {
  const { key, name, use, bytes, partly = 0, size, note, get } = download;
  const asking = removal.asking === key;
  if (bytes > 0) {
    return (
      <StoredRow name={name} size={bytes} hint={<HintOrQuestion hint={note ?? use} question={comesByItself(download) ? 'HiLight downloads it again when you need it.' : 'You can download it again here.'} asking={asking} />}>
        <RemoveButtons label={`Remove ${name}`} asking={asking} onAsk={() => removal.ask(key)} onKeep={removal.keep} onRemove={onRemove}>
          Remove
        </RemoveButtons>
      </StoredRow>
    );
  }
  const downloadButton = get && (
    <SmallAction label={`Download ${name}`} onClick={get}>
      Download
    </SmallAction>
  );
  if (partly > 0) {
    const hint = note ?? `${sizeText(partly)} of ${sizeText(size ?? partly)} is on this ${deviceNoun()}. Press Download to get the rest.`;
    return (
      <StoredRow name={name} size={size} hint={<HintOrQuestion hint={hint} question="You can download it again here." asking={asking} />}>
        <RemoveButtons label={`Remove ${name}`} asking={asking} onAsk={() => removal.ask(key)} onKeep={removal.keep} onRemove={onRemove} beside={downloadButton}>
          Remove
        </RemoveButtons>
      </StoredRow>
    );
  }
  return (
    <StoredRow
      name={name}
      size={size}
      hint={
        <span class="settings-row-hint" role="status">
          {note ?? use}
        </span>
      }
    >
      {downloadButton && <span class="space-part-actions">{downloadButton}</span>}
    </StoredRow>
  );
}

/** Translation and voices have no Download button: HiLight gets them when they are used. */
const comesByItself = (download: Download): boolean => download.size === undefined;
const removedText = (download: Download): string => (comesByItself(download) ? 'Removed. HiLight downloads it again when you need it.' : 'Removed. You can download it again.');

interface DownloadList {
  /** On the device, biggest first; one removed since the page was opened stays in its place, to be downloaded again. */
  here: Download[];
  /**
   * Not on the device when the page was opened; one downloaded since stays in its place, under the finger. Those of the
   * language being read only: the others would be a long list of languages.
   */
  elsewhere: Download[];
  remove(list: readonly Download[]): void;
}

function useDownloadList(removal: Removal): DownloadList {
  // Each download as it was last seen on the device: a removed one keeps its size and its place in the list.
  const seen = useRef(new Map<string, Download>()).current;
  const fetched = useRef(new Set<string>()).current;
  for (const download of allDownloads.value) if (download.bytes > 0 && !fetched.has(download.key)) seen.set(download.key, download);
  const now = new Map(allDownloads.value.map((download) => [download.key, download]));
  const shown = (before: Download): Download => {
    const download = now.get(before.key);
    const removed = { ...before, bytes: 0, partly: 0, size: before.bytes, note: removedText(before), get: undefined };
    if (removal.isGoing(before.key)) return removed;
    if (download && download.bytes > 0) return download;
    // Its own note says how downloading it again goes, or why that stopped.
    return { ...removed, note: (!comesByItself(before) && download?.note) || removed.note, get: download?.get, partly: download?.partly };
  };
  return {
    here: [...seen.values()].sort((a, b) => b.bytes - a.bytes).map(shown),
    elsewhere: allDownloads.value
      .filter((download) => !seen.has(download.key) && (!download.language || download.language === language.value))
      .map((download) => {
        const { key, get } = download;
        if (removal.isGoing(key)) return { ...download, bytes: 0, partly: 0, get: undefined };
        if (download.bytes > 0) return { ...download, note: 'Downloaded. You can use it without the internet.' };
        return {
          ...download,
          get: get && (() => {
            fetched.add(key);
            get();
          }),
        };
      }),
    remove: (list) => {
      for (const download of list) void removal.remove(download.key, () => removeDownload(download));
    },
  };
}

/** Remove every download at once, where there is more than one. */
function RemoveAll({ downloads, removal, onRemove }: { downloads: readonly Download[]; removal: Removal; onRemove(list: readonly Download[]): void }): JSX.Element | null {
  if (downloads.length < 2) return null;
  const label = `Remove all ${sizeText(bytesOf(downloads))}`;
  return (
    <div class="settings-row-block">
      <p class="settings-row-hint">Your words and books stay when you remove downloads.</p>
      <RemoveButtons label={label} class="remove-all" asking={removal.asking === ALL_DOWNLOADS} onAsk={() => removal.ask(ALL_DOWNLOADS)} onKeep={removal.keep} onRemove={() => onRemove(downloads)}>
        {label}
      </RemoveButtons>
    </div>
  );
}

const BOOK_MESSAGE = 'removed-book';

/** The books, biggest first; a removed one is said to be gone where its row was. */
function Books({ books, removal }: { books: readonly SpacePart[] | null; removal: Removal }): JSX.Element {
  const [removedAt, setRemovedAt] = useState(0);
  const rows = (books ?? []).map((book, index) => <BookRow key={book.key} book={book} removal={removal} onRemoved={() => setRemovedAt(index)} />);
  return (
    <CardSection title="Books">
      {books?.length === 0 && messageAt('data', BOOK_MESSAGE) === null && <p class="storage-none">{`There are no books on this ${deviceNoun()}.`}</p>}
      {rows.slice(0, removedAt)}
      <PlacedMessage place="data" itemKey={BOOK_MESSAGE} class="data-row-message" />
      {rows.slice(removedAt)}
    </CardSection>
  );
}

function BookRow({ book, removal, onRemoved }: { book: SpacePart; removal: Removal; onRemoved(): void }): JSX.Element {
  const code = book.language ?? '';
  // Counted only when the words of the language are in memory: reading every language's would take a while.
  const words = vocabulary.inMemory(code) ? savedWordCount(code, levels.value).total : 0;
  const keep = words > 0 ? `You keep your ${formatCount(words)} ${languageName(code)} ${words === 1 ? 'word' : 'words'} and your place.` : 'You keep your words and your place.';
  const remove = () => {
    onRemoved();
    void removal.remove(book.key, () => removePart(book));
    sayInPlace('data', BOOK_MESSAGE, `Removed “${book.name}”. Your words are still here. To read the book again, open the file you added it from.`);
  };
  const asking = removal.asking === book.key;
  return (
    <StoredRow name={book.name} size={book.bytes} hint={<HintOrQuestion hint={languageName(code)} question={keep} asking={asking} />}>
      <RemoveButtons label={`Remove ${book.name}`} asking={asking} onAsk={() => removal.ask(book.key)} onKeep={removal.keep} onRemove={remove}>
        Remove
      </RemoveButtons>
    </StoredRow>
  );
}

/** Where the word forms come from and their licences, as the licences ask. */
export function Sources(): JSX.Element | null {
  const manifest = formTablesManifest.value;
  if (!manifest) return null;
  const files = Object.values(manifest.languages).flatMap(({ files }) => files);
  return (
    <details class="data-sources storage-sources">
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