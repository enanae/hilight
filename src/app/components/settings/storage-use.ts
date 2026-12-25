/**
 * What HiLight keeps on the device, measured once each time Storage is opened (reading every file and saved word takes a
 * while), for Storage and the page one step in from it. A removal then only takes its own part out (Ane, 25 Dec 2026).
 */
import { batch, computed, signal } from '@preact/signals';
import { analyserFor } from '../../../text/analysers/index';
import { translationDataOnDevice } from '../../../translate/translator';
import { storedVoiceData } from '../../../voice/built-in-voice';
import { refreshAnalyserDownloaded } from '../../analysers';
import { refreshFormTables } from '../../form-tables';
import { dictionarySize, refreshDictionary } from '../../offline-dictionaries';
import { freePart, otherPart, spaceParts, spaceUse, type SpacePart, type SpaceUse } from '../../space';
import { LANGUAGES } from '../../state';
import { bytesTaken, downloads, type Download } from './stored-downloads';

/** What the browser said on opening that HiLight takes and may take; null where it does not say, or not yet. */
const deviceSpace = signal<SpaceUse | null>(null);
/** Books, the reading log, and what storedParts measures; null until measured. */
const kept = signal<readonly SpacePart[] | null>(null);
/** What the browser counts beyond all that is measured, which no removal or download here changes; null until measured. */
const unmeasured = signal<SpacePart | null>(null);
const translationBytes = signal(0);
const voiceBytes = signal(0);

const measureTranslation = () => translationDataOnDevice().then(({ bytes }) => void (translationBytes.value = bytes), () => void (translationBytes.value = 0));
const measureVoices = () => storedVoiceData().then(({ bytes }) => void (voiceBytes.value = bytes), () => void (voiceBytes.value = 0));

/** What was removed in this visit, in order, with what stayed of each. A measure begun before a removal still counts it. */
const removals: { key: string; left: SpacePart | null }[] = [];

const without = (parts: readonly SpacePart[], { key, left }: (typeof removals)[number]): SpacePart[] =>
  parts.flatMap((part) => (part.key !== key ? [part] : left ? [left] : []));

/** Measure everything, for a page that shows it. */
export async function measureStorage(): Promise<void> {
  const removedBefore = removals.length;
  const measuringDownloads = Promise.all([
    measureTranslation(),
    measureVoices(),
    refreshFormTables(),
    ...LANGUAGES.filter(({ code }) => analyserFor(code)).map(({ code }) => refreshAnalyserDownloaded(code)),
    ...LANGUAGES.filter(({ code }) => dictionarySize(code) > 0).map(({ code }) => refreshDictionary(code)),
  ]);
  const [use, parts] = await Promise.all([spaceUse(), spaceParts(), measuringDownloads.catch(() => {})]);
  batch(() => {
    deviceSpace.value = use;
    kept.value = removals.slice(removedBefore).reduce(without, parts);
    unmeasured.value = use && otherPart(use.usage, [...parts, { bytes: bytesTaken(allDownloads.value) }]);
  });
}

export const allDownloads = computed<Download[]>(() => downloads({ translation: translationBytes.value, voices: voiceBytes.value }));

export const bytesOf = (parts: readonly { bytes: number }[]): number => parts.reduce((sum, part) => sum + part.bytes, 0);

const isBook = (part: SpacePart): boolean => part.key.startsWith('book:');

/** The books kept, biggest first; null until measured. */
export const keptBooks = computed(() => kept.value?.filter(isBook) ?? null);

/** What HiLight needs and the reader's own words, notes and log, with what the browser counts beyond them; null until measured. */
export const keptFiles = computed<SpacePart[] | null>(() => {
  if (!kept.value) return null;
  return [...kept.value.filter((part) => !isBook(part)), ...(unmeasured.value ? [unmeasured.value] : [])].sort((a, b) => b.bytes - a.bytes);
});

/** How much of the browser's room is taken when HiLight takes `usage`; null where the browser does not say. */
export function spaceWith(usage: number): SpaceUse | null {
  return deviceSpace.value && { usage, quota: deviceSpace.value.quota };
}

/** Remove a part that can go, or what of it can. */
export async function removePart(part: SpacePart): Promise<void> {
  const removal = { key: part.key, left: await freePart(part) };
  removals.push(removal);
  kept.value = kept.value && without(kept.value, removal);
}

/** Remove a download; it can be downloaded again. */
export async function removeDownload(download: Download): Promise<void> {
  await download.remove();
  if (download.key === 'translation') await measureTranslation();
  if (download.key === 'voices') await measureVoices();
}
