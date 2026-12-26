/**
 * The language models for on-device translation: Mozilla's Firefox
 * Translations models (MPL 2.0), one per direction between English and each
 * language. Every other pair goes through English in two steps. The table
 * (models.json) holds each file's name, size and SHA-256; the files are
 * fetched from one base address, set at build time with
 * VITE_TRANSLATION_MODELS. Without it, on-device translation is off.
 */
import type { ExpectedFile } from '../downloads/fetch-checked';
import { hostedPairs, modelBase } from './model-base';
import table from './models.json';

interface ModelFile {
  type: string;
  name: string;
  size: number;
  sha256: string;
}
interface PairEntry {
  version: string;
  /** memory the engine takes with this model loaded, in MB: measured in Chrome (2026-11) for one model of each size */
  memoryMb: number;
  files: ModelFile[];
}

const PAIRS: Record<string, PairEntry | undefined> = table.pairs;

/** Memory taken once per engine, counted only once when two models share one (measured: es→nb took 56 MB less than its two models apart). */
const SHARED_MB = 56;

/** Keys of the models that translate `from` into `to`, in order: one, two (through English), or null when there are none. */
export function modelSteps(from: string, to: string): string[] | null {
  if (from === to) return null;
  const steps = from === 'en' || to === 'en' ? [`${from}${to}`] : [`${from}en`, `en${to}`];
  const hosted = hostedPairs();
  return steps.every((key) => PAIRS[key] && (hosted === null || hosted.has(key))) ? steps : null;
}

/** One model's files, with the addresses they are fetched from. */
export function modelFiles(key: string): (ExpectedFile & { type: string })[] {
  const entry = PAIRS[key];
  if (!entry) throw new Error(`No translation model ${key}`);
  const base = new URL(modelBase(), location.href);
  return entry.files.map((file) => ({ type: file.type, url: new URL(`${key}/${file.name}`, base).href, size: file.size, sha256: file.sha256 }));
}

/** The download of these models, in bytes. */
export function modelBytes(keys: string[]): number {
  return keys.reduce((sum, key) => sum + (PAIRS[key]?.files.reduce((s, file) => s + file.size, 0) ?? 0), 0);
}

/** The memory the engine takes with these models, in MB. */
export function modelMemoryMb(keys: string[]): number {
  const sum = keys.reduce((total, key) => total + (PAIRS[key]?.memoryMb ?? 0), 0);
  return sum - SHARED_MB * Math.max(0, keys.length - 1);
}

/** Every model key in the table. */
export function allModelKeys(): string[] {
  return Object.keys(PAIRS);
}
