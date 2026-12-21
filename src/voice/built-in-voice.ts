/**
 * HiLight's built-in voices (Ane, 17 Dec 2026): for readers whose device has no voice for the book's language, and
 * for readers who prefer them. The voice is downloaded once, after the reader agrees, checked and kept on the device
 * (Cache API 'hilight-voice-data'); it speaks in a worker (voice.worker.ts) that ends after a while unused and makes
 * room by putting a language pack's worker to sleep first (big-workers.ts). What it said lately is kept, so a word
 * heard again, or made ahead (sayAhead), plays at once.
 */
import runtimeUrl from '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url';
import phonemizerUrl from '@diffusionstudio/piper-wasm/build/piper_phonemize.wasm?url';
import phonemizerDataUrl from '@diffusionstudio/piper-wasm/build/piper_phonemize.data?url';
import { endTurn, someoneWaits, takeTurn, type BigWorker, type BigWorkerKind } from '../big-workers';
import { createFileStore, DownloadError, downloadFailureMessages, type DownloadProgress, type StoredData } from '../translate/files';
import { builtInVoice, hasBuiltInVoices, languagesWithVoices, type BuiltInVoice } from './voice-table';
import type { VoiceLoadRequest, VoiceReply, VoiceSayRequest } from './voice.worker';

export const VOICE_CACHE = 'hilight-voice-data';

const MESSAGES = downloadFailureMessages('voice files');
const voiceFiles = createFileStore(VOICE_CACHE, (reason, detail) => new DownloadError(reason, detail, MESSAGES[reason]));

/** The engine's own files, the same for every voice: ONNX Runtime, and espeak-ng for Piper. Sizes in bytes, about. */
const ENGINE_BYTES = { runtime: 14.8e6, phonemizer: 18.7e6 };

/** A worker unused this long ends, to give its memory back. */
const SLEEP_AFTER_MS = 30_000;
/**
 * The longest the voice's worker may be silent while it loads or speaks. It reports each model it loads and each step
 * of speaking (about a second apart in Chrome; Piper answers a word in a fraction of a second), so silence this long
 * means the browser ended it: iPhone Safari ends a worker that runs out of memory without an error event (iPhone
 * simulator, 18 Dec 2026).
 */
const SILENT_FOR_MS = 20_000;

/** The same while it loads: before its first model is loaded, the engine itself is compiled. */
const LOAD_SILENT_FOR_MS = 60_000;

/** The voice's worker ended or stopped answering: Listen reads with the device's voice instead (listen.ts). */
export class VoiceStopped extends Error {
  override name = 'VoiceStopped';
}
/** How many sounds made lately are kept. */
const KEPT_SOUNDS = 40;

export interface Sound {
  samples: Float32Array;
  sampleRate: number;
}

/** The whole first download for a language's voice, in MB: the voice and the engine files it needs. */
export function voiceDownloadMb(voice: BuiltInVoice): number {
  const engine = ENGINE_BYTES.runtime + (voice.engine === 'piper' ? ENGINE_BYTES.phonemizer : 0);
  return Math.round(voice.downloadMb + engine / 1e6);
}

/**
 * Voices found on this device in this visit. Looking a voice's files up in the cache made iPhone Safari hold them in
 * memory, about 140 MB more for each word read aloud with Supertonic (iPhone simulator, 18 Dec 2026): they are looked
 * up once a visit.
 */
const knownStored = new Set<string>();

/** Whether the language's built-in voice is on this device, so it can speak with no download. */
export async function voiceStored(lang: string): Promise<boolean> {
  const voice = builtInVoice(lang);
  if (!voice) return false;
  if (knownStored.has(voice.id)) return true;
  const found = await voiceFiles.storedOf(voice.files);
  const stored = found.size === voice.files.length;
  if (stored) knownStored.add(voice.id);
  return stored;
}

/** How many voice files are on this device and how many bytes they take (Settings, Data). */
export const storedVoiceData = (): Promise<StoredData> => voiceFiles.storedData();

/**
 * Delete the voice files this device can no longer use: a voice left out here (the Supertonic voices on an iPhone,
 * turned off there on 17 Dec 2026 after one had been downloaded: about 160 MB kept for nothing), a voice no longer in
 * the table, and engine files of an earlier version. Nothing is deleted in a build without voices.
 */
export async function dropUnusableVoices(): Promise<void> {
  if (!hasBuiltInVoices()) return;
  const voices = languagesWithVoices().flatMap((lang) => builtInVoice(lang) ?? []);
  const engine = [runtimeUrl, ...(voices.some((voice) => voice.engine === 'piper') ? [phonemizerUrl, phonemizerDataUrl] : [])];
  await voiceFiles.pruneStored([...engine, ...voices.flatMap((voice) => voice.files.map((file) => file.url))]);
}

/** Delete every downloaded voice (Settings, Data). */
export async function removeVoices(): Promise<void> {
  knownStored.clear();
  speaker?.stop();
  speaker = null;
  sounds.clear();
  await voiceFiles.removeStored();
}

/** An engine file from the site, kept in the voice cache so the voice also works offline. */
async function engineFile(url: string): Promise<ArrayBuffer> {
  const cache = typeof caches === 'undefined' ? null : await caches.open(VOICE_CACHE).catch(() => null);
  const kept = await cache?.match(url);
  if (kept) return kept.arrayBuffer();
  const response = await fetch(url);
  if (!response.ok) throw new DownloadError('server', `Download of ${url} failed: HTTP ${response.status}`, MESSAGES.server);
  const bytes = await response.arrayBuffer();
  await cache?.put(url, new Response(bytes.slice(0), { headers: { 'Content-Length': String(bytes.byteLength) } })).catch(() => undefined);
  return bytes;
}

/** One voice's worker: started when asked, ended when unused for a while or when a language pack needs the room. */
class Speaker implements BigWorker {
  private worker: Promise<Worker> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private asking = 0;
  /** Counts ends, so that a start that waited for the turn while the voice was ended gives the turn back. */
  private ends = 0;
  private nextId = 0;
  private readonly waiting = new Map<number, { resolve(sound: Sound): void; reject(error: Error): void }>();
  /** Ends the worker when it has been silent too long while asked something (SILENT_FOR_MS). */
  private watchdog: ReturnType<typeof setTimeout> | null = null;

  /** The voice and the language it was started for, for crash-guard.ts. */
  readonly what: BigWorkerKind;

  constructor(
    readonly voice: BuiltInVoice,
    language: string,
  ) {
    this.what = { kind: 'voice', language };
  }

  get running(): boolean {
    return this.worker !== null;
  }

  async say(text: string, lang: string, onProgress?: DownloadProgress): Promise<Sound> {
    this.asking++;
    this.cancelSleep();
    try {
      const worker = await (this.worker ??= this.start(onProgress));
      const id = this.nextId++;
      return await new Promise<Sound>((resolve, reject) => {
        this.waiting.set(id, { resolve, reject });
        worker.postMessage({ type: 'say', id, text, lang } satisfies VoiceSayRequest);
        this.heard();
      });
    } catch (error) {
      // Looked up again next time: the browser may have cleared the files.
      knownStored.delete(this.voice.id);
      this.end();
      throw error;
    } finally {
      this.asking--;
      // A language pack waiting for the turn starts as soon as this answer is given (big-workers.ts).
      if (this.asking === 0 && someoneWaits()) this.end();
      else this.sleepLater();
    }
  }

  sleepNow(): void {
    if (this.asking === 0) this.end();
  }

  stop(): void {
    this.end();
  }

  private async start(onProgress?: DownloadProgress): Promise<Worker> {
    const { voice } = this;
    const ends = this.ends;
    // Only made sure of here: the worker reads each file from the device itself, one at a time (voice.worker.ts).
    const stopper = new AbortController();
    download = stopper;
    let unstored: (ArrayBuffer | null)[];
    try {
      unstored = await voiceFiles.keepFiles(voice.files, onProgress, stopper.signal);
    } finally {
      if (download === stopper) download = null;
    }
    const [runtime, phonemizer, phonemizerData] = await Promise.all([
      engineFile(runtimeUrl),
      voice.engine === 'piper' ? engineFile(phonemizerUrl) : undefined,
      voice.engine === 'piper' ? engineFile(phonemizerDataUrl) : undefined,
    ]);
    mark('waiting for the turn');
    await takeTurn(this);
    mark('has the turn');
    if (ends !== this.ends) {
      endTurn(this);
      throw new Error('The voice was put to sleep before it started');
    }
    const worker = new Worker(new URL('./voice.worker.ts', import.meta.url), { type: 'module' });
    const files = voice.files.map((file, i) => ({ name: file.url.split('/').at(-1)!, url: file.url, size: file.size, bytes: unstored[i] ?? undefined }));
    await new Promise<void>((resolve, reject) => {
      // Loading is watched as speaking is, with more time: the engine's first model takes about 13 s in the simulator.
      let loading: ReturnType<typeof setTimeout> | null = null;
      const loadHeard = (done = false) => {
        if (loading !== null) clearTimeout(loading);
        loading = done ? null : setTimeout(() => reject(new VoiceStopped('The voice stopped while it was loading')), LOAD_SILENT_FOR_MS);
      };
      loadHeard();
      worker.onmessage = (event: MessageEvent<VoiceReply>) => {
        const reply = event.data;
        if (reply.type === 'loaded') {
          loadHeard(true);
          mark('ready');
          resolve();
        } else if (reply.type === 'failed' && reply.id === undefined) {
          loadHeard(true);
          reject(new Error(reply.message));
        } else {
          if (reply.type === 'loading') loadHeard(loading === null);
          this.answer(reply);
        }
      };
      worker.onerror = (event) => {
        loadHeard(true);
        reject(new VoiceStopped(event.message || 'The voice could not start'));
      };
      const engineFiles = { runtime, phonemizer, phonemizerData };
      const transfer = [...files.map((file) => file.bytes), runtime, phonemizer, phonemizerData].filter((buffer): buffer is ArrayBuffer => buffer !== undefined);
      worker.postMessage({ type: 'load', engine: voice.engine, cache: VOICE_CACHE, files, engineFiles } satisfies VoiceLoadRequest, transfer);
    });
    worker.onerror = () => {
      this.failAll(new VoiceStopped('The voice stopped'));
      this.end();
    };
    return worker;
  }

  /** The worker was just asked or just answered: it has SILENT_FOR_MS more to say something, while anything is asked. */
  private heard(): void {
    if (this.watchdog !== null) clearTimeout(this.watchdog);
    this.watchdog = null;
    if (this.waiting.size === 0) return;
    this.watchdog = setTimeout(() => {
      this.watchdog = null;
      this.failAll(new VoiceStopped('The voice stopped answering'));
      this.end();
    }, SILENT_FOR_MS);
  }

  private answer(reply: VoiceReply): void {
    if (reply.type === 'loading') {
      mark(reply.step);
      this.heard();
    }
    if (reply.type === 'loaded' || reply.type === 'loading' || reply.id === undefined) return;
    const waiting = this.waiting.get(reply.id);
    this.waiting.delete(reply.id);
    if (reply.type === 'said') waiting?.resolve({ samples: reply.samples, sampleRate: reply.sampleRate });
    else waiting?.reject(new Error(reply.message));
    this.heard();
  }

  private failAll(error: Error): void {
    for (const { reject } of this.waiting.values()) reject(error);
    this.waiting.clear();
  }

  private sleepLater(): void {
    if (this.asking > 0 || this.worker === null) return;
    this.cancelSleep();
    this.timer = setTimeout(() => this.sleepNow(), SLEEP_AFTER_MS);
  }

  private cancelSleep(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private end(): void {
    this.ends++;
    this.cancelSleep();
    const ending = this.worker;
    this.worker = null;
    this.failAll(new Error('The voice was put to sleep'));
    void ending?.then(
      (worker) => worker.terminate(),
      () => undefined,
    );
    endTurn(this);
  }
}

/** How far the voice's start has got, as a performance mark ("hilight-voice: has the turn"), for the iPhone probe. */
function mark(step: string): void {
  try {
    performance.mark(`hilight-voice: ${step}`);
  } catch {
    // Marks are only for measuring.
  }
}

let speaker: Speaker | null = null;
/** The voice's download under way, if any: Stop ends it. */
let download: AbortController | null = null;

/** Stop the voice's download (the reader pressed Stop): what has arrived whole stays, the rest comes next time. */
export function stopVoiceDownload(): void {
  download?.abort();
}

/** What was said lately, by language and text, oldest first. */
const sounds = new Map<string, Promise<Sound>>();

function speakerFor(voice: BuiltInVoice, lang: string): Speaker {
  if (speaker?.voice.id !== voice.id) {
    speaker?.stop();
    speaker = new Speaker(voice, lang);
  }
  return speaker;
}

/**
 * The sound of `text` in the language's built-in voice: kept from before, else made (downloading the voice first if it
 * is not on the device, which the caller asks the reader about). Rejects when the language has no built-in voice.
 */
export function soundOf(text: string, lang: string, onProgress?: DownloadProgress): Promise<Sound> {
  const voice = builtInVoice(lang);
  if (!voice) return Promise.reject(new Error(`No built-in voice for ${lang}`));
  const key = `${lang}\u0000${text}`;
  const kept = sounds.get(key);
  if (kept) {
    sounds.delete(key);
    sounds.set(key, kept);
    return kept;
  }
  const made = speakerFor(voice, lang).say(text, lang, onProgress);
  sounds.set(key, made);
  made.catch(() => sounds.delete(key));
  while (sounds.size > KEPT_SOUNDS) sounds.delete(sounds.keys().next().value!);
  return made;
}

/**
 * Make the sound of words the reader is likely to ask for next, so that Listen plays them at once (Korean and Japanese
 * take about two seconds a word). Only while the voice is already running because the reader is listening: this
 * never downloads a voice or starts one, so a reader who does not listen pays nothing, and a language pack that needs
 * the memory is not pushed out.
 */
export function sayAhead(texts: readonly string[], lang: string): void {
  const voice = builtInVoice(lang);
  if (!voice || speaker?.voice.id !== voice.id || !speaker.running || someoneWaits()) return;
  for (const text of texts) soundOf(text, lang).catch(() => undefined);
}

let audio: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;

/**
 * Ready the page's sound while the reader's press is still going on: iOS lets a page play only after a press has
 * started its sound, and the voice's answer comes later, after the press.
 */
export function unlockAudio(): void {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
}

/** Play a sound, stopping the one before. */
export async function play(sound: Sound): Promise<void> {
  unlockAudio();
  if (audio!.state === 'suspended') await audio!.resume();
  const context = audio!;
  playing?.stop();
  const buffer = context.createBuffer(1, sound.samples.length, sound.sampleRate);
  buffer.copyToChannel(sound.samples as Float32Array<ArrayBuffer>, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  playing = source;
}
