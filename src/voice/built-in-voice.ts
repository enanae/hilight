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
import { DownloadError, downloadFailureMessages } from '../downloads/download-failure';
import type { ExpectedFile } from '../downloads/fetch-checked';
import { createFileStore, type DownloadProgress, type StoredData } from '../downloads/file-store';
import { builtInVoice, hasBuiltInVoices, languagesWithVoices, type BuiltInVoice } from './voice-table';
import type { VoiceLoadRequest, VoiceReply, VoiceSayRequest } from './voice.worker';

export const VOICE_CACHE = 'hilight-voice-data';

const MESSAGES = downloadFailureMessages('voice files');
const voiceFiles = createFileStore(VOICE_CACHE, (reason, detail) => new DownloadError(reason, detail, MESSAGES[reason]));

/** The engine's own files, the same for every voice: ONNX Runtime, and espeak-ng for Piper (sizes held by a test). */
const RUNTIME: ExpectedFile = { url: runtimeUrl, size: 14_848_852 };
const PHONEMIZER: ExpectedFile = { url: phonemizerUrl, size: 635_212 };
const PHONEMIZER_DATA: ExpectedFile = { url: phonemizerDataUrl, size: 18_077_249 };
export const ENGINE_FILES = { runtime: RUNTIME, phonemizer: PHONEMIZER, phonemizerData: PHONEMIZER_DATA };

const engineFilesOf = (voice: BuiltInVoice): ExpectedFile[] => (voice.engine === 'piper' ? [RUNTIME, PHONEMIZER, PHONEMIZER_DATA] : [RUNTIME]);
/** Everything the voice needs on this device to speak: its own files first, as they are stored. */
const filesOf = (voice: BuiltInVoice): ExpectedFile[] => [...voice.files, ...engineFilesOf(voice)];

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
  const engine = engineFilesOf(voice).reduce((sum, file) => sum + file.size, 0);
  return Math.round(voice.downloadMb + engine / 1e6);
}

/** Whether the language's built-in voice is on this device, so it can speak with no download (its files are looked up once a visit: files.ts). */
export async function voiceStored(lang: string): Promise<boolean> {
  const voice = builtInVoice(lang);
  if (!voice) return false;
  // Running, it can speak also where its files could not be kept (a private window): no second download is asked for.
  if (speaker?.voice.id === voice.id && speaker.running) return true;
  const files = filesOf(voice);
  return (await voiceFiles.storedOf(files)).size === files.length;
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
  await voiceFiles.pruneStored([RUNTIME, ...voices.flatMap(filesOf)].map((file) => file.url));
}

/** Delete every downloaded voice (Settings, Data), and stop the download of one. */
export async function removeVoices(): Promise<void> {
  stopVoiceDownload();
  speaker?.stop();
  speaker = null;
  sounds.clear();
  await voiceFiles.removeStored();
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

  say(text: string, lang: string): Promise<Sound> {
    return this.withWorker((worker) => {
      const id = this.nextId++;
      return new Promise<Sound>((resolve, reject) => {
        this.waiting.set(id, { resolve, reject });
        worker.postMessage({ type: 'say', id, text, lang } satisfies VoiceSayRequest);
        this.heard();
      });
    });
  }

  /** Download the voice if it is not on the device, and start it. */
  async ready(onProgress?: DownloadProgress): Promise<void> {
    await this.withWorker(() => undefined, onProgress);
  }

  private async withWorker<T>(work: (worker: Worker) => T | Promise<T>, onProgress?: DownloadProgress): Promise<T> {
    this.asking++;
    this.cancelSleep();
    try {
      return await work(await (this.worker ??= this.start(onProgress)));
    } catch (error) {
      // Looked up again next time: the browser may have cleared the files.
      voiceFiles.forget(filesOf(this.voice));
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
      unstored = await voiceFiles.keepFiles(filesOf(voice), onProgress, stopper.signal);
    } finally {
      if (download === stopper) download = null;
    }
    const [runtime, phonemizer, phonemizerData] = await this.engineBytes(unstored.slice(voice.files.length));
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
      const engineFiles = { runtime: runtime!, phonemizer, phonemizerData };
      const transfer = [...files.map((file) => file.bytes), runtime, phonemizer, phonemizerData].filter((buffer): buffer is ArrayBuffer => buffer !== undefined);
      worker.postMessage({ type: 'load', engine: voice.engine, cache: VOICE_CACHE, files, engineFiles } satisfies VoiceLoadRequest, transfer);
    });
    worker.onerror = () => {
      this.failAll(new VoiceStopped('The voice stopped'));
      this.end();
    };
    return worker;
  }

  /** The bytes of the engine's files, which the worker is handed: those that could not be stored, and the others read from the device. */
  private async engineBytes(unstored: readonly (ArrayBuffer | null)[]): Promise<ArrayBuffer[]> {
    const files = engineFilesOf(this.voice);
    return Promise.all(files.map(async (file, i) => unstored[i] ?? (await voiceFiles.fetchFiles([file]))[0]!));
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
 * Download the language's voice, if it is not on this device, and start it, so that it can speak at once. The caller
 * asks the reader about the download. Rejects when the language has no built-in voice.
 */
export function readyVoice(lang: string, onProgress?: DownloadProgress): Promise<void> {
  const voice = builtInVoice(lang);
  return voice ? speakerFor(voice, lang).ready(onProgress) : Promise.reject(new Error(`No built-in voice for ${lang}`));
}

/** The sound of `text` in the language's built-in voice: kept from before, else made. Rejects when the language has none. */
export function soundOf(text: string, lang: string): Promise<Sound> {
  const voice = builtInVoice(lang);
  if (!voice) return Promise.reject(new Error(`No built-in voice for ${lang}`));
  const key = `${lang}\u0000${text}`;
  const kept = sounds.get(key);
  if (kept) {
    sounds.delete(key);
    sounds.set(key, kept);
    return kept;
  }
  const made = speakerFor(voice, lang).say(text, lang);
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
/** Counts what was asked to play or to stop, so that a sound that waited for the page's sound to start is not played late. */
let plays = 0;

/**
 * Ready the page's sound while the reader's press is still going on: iOS lets a page play only after a press has
 * started its sound, and the voice's answer comes later, after the press.
 */
export function unlockAudio(): void {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
}

/** Stop the sound that plays, and any that waits to. */
export function stopPlaying(): void {
  plays++;
  playing?.stop();
  playing = null;
}

/** Play a sound, stopping the one before. */
export async function play(sound: Sound): Promise<void> {
  stopPlaying();
  const mine = plays;
  unlockAudio();
  if (audio!.state === 'suspended') await audio!.resume();
  if (mine !== plays) return;
  const context = audio!;
  const buffer = context.createBuffer(1, sound.samples.length, sound.sampleRate);
  buffer.copyToChannel(sound.samples as Float32Array<ArrayBuffer>, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  playing = source;
}
