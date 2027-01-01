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
import { endTurn, someoneWaits, takeTurn, turnHolder, type BigWorker, type BigWorkerKind } from '../big-workers';
import { DownloadError, downloadFailureMessages } from '../downloads/download-failure';
import type { ExpectedFile } from '../downloads/fetch-checked';
import { createFileStore, type DownloadProgress, type StoredData } from '../downloads/file-store';
import type { Sound } from './play-sound';
import type { Speech } from './speech-turns';
import { builtInVoice, earlierVoice, hasBuiltInVoices, languagesWithVoices, type BuiltInVoice } from './voice-table';
import type { VoiceAheadRequest, VoiceLoadRequest, VoiceReply, VoiceSayRequest } from './voice.worker';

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
/** A sound made ahead was dropped for one the reader is likelier to ask for: the voice itself is well. */
class NoLongerNeeded extends Error {}

/** How many sounds made lately are kept. */
const KEPT_SOUNDS = 40;

/** The whole first download for a language's voice, in MB: the voice and the engine files it needs. */
export function voiceDownloadMb(voice: BuiltInVoice): number {
  const engine = engineFilesOf(voice).reduce((sum, file) => sum + file.size, 0);
  return Math.round(voice.downloadMb + engine / 1e6);
}

/** Languages read with their earlier voice in this visit, as the present one is not on this device (voiceStored). */
const withEarlierVoice = new Set<string>();

/** Whether the language is read with the voice it had before, while the present one waits to be downloaded. */
export const usesEarlierVoice = (lang: string): boolean => withEarlierVoice.has(lang);

/** The voice that reads the language now. */
export const voiceInUse = (lang: string): BuiltInVoice | null => (usesEarlierVoice(lang) ? earlierVoice(lang) : builtInVoice(lang));

/**
 * Whether a built-in voice for the language is on this device, so it can speak with no download: the present one, or else
 * the one the language had before, which then reads it (usesEarlierVoice).
 */
export async function voiceStored(lang: string): Promise<boolean> {
  withEarlierVoice.delete(lang);
  if (await isStored(builtInVoice(lang))) return true;
  if (!(await isStored(earlierVoice(lang)))) return false;
  withEarlierVoice.add(lang);
  return true;
}

/** Whether the voice can speak with no download (its files are looked up once a visit: files.ts). */
async function isStored(voice: BuiltInVoice | null): Promise<boolean> {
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
 * the table, a language's earlier voice once the present one is here, and engine files of an earlier version. Nothing is deleted in a build without voices.
 */
export async function dropUnusableVoices(): Promise<void> {
  if (!hasBuiltInVoices()) return;
  const usable = await Promise.all(
    languagesWithVoices().map(async (lang) => {
      const voice = builtInVoice(lang);
      const earlier = earlierVoice(lang);
      return earlier === null || (await isStored(voice)) ? [voice] : [voice, earlier];
    }),
  );
  const voices = usable.flat().filter((voice) => voice !== null);
  await voiceFiles.pruneStored([RUNTIME, ...voices.flatMap(filesOf)].map((file) => file.url));
}

/** Delete every downloaded voice (Settings, Data), and stop the download of one. */
export async function removeVoices(): Promise<void> {
  stopVoiceDownload();
  speaker?.stop();
  speaker = null;
  sounds.clear();
  withEarlierVoice.clear();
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
  private readonly waiting = new Map<number, Speech & { ahead: boolean; resolve(sound: Sound): void; reject(error: Error): void }>();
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

  /** Make the sound of `text`; `ahead` when the reader has not asked for it, so that what the reader asks for goes first. */
  say(text: string, lang: string, ahead: boolean): Promise<Sound> {
    return this.withWorker((worker) => {
      const id = this.nextId++;
      return new Promise<Sound>((resolve, reject) => {
        this.waiting.set(id, { text, lang, ahead, resolve, reject });
        worker.postMessage({ type: 'say', id, text, lang, ahead } satisfies VoiceSayRequest);
        this.heard();
      });
    });
  }

  /** The reader asked for `text`, which may still be being made ahead: it goes first now (speech-turns.ts). */
  first(text: string, lang: string): void {
    const making = this.beingMade(text, lang);
    if (!making) return;
    making[1].ahead = false;
    this.tell({ type: 'first', text, lang });
  }

  /** Stop making `text`, unless the reader has asked for it. */
  drop(text: string, lang: string): void {
    const making = this.beingMade(text, lang);
    if (!making?.[1].ahead) return;
    this.waiting.delete(making[0]);
    this.tell({ type: 'drop', text, lang });
    making[1].reject(new NoLongerNeeded());
  }

  private beingMade = (text: string, lang: string) => [...this.waiting].find(([, speech]) => speech.text === text && speech.lang === lang);

  private tell(request: VoiceAheadRequest): void {
    void this.worker?.then((worker) => worker.postMessage(request));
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
      if (error instanceof NoLongerNeeded) throw error;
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

  /** Sounds made ahead do not keep another worker waiting: only what the reader asked for is finished first. */
  sleepNow(): void {
    const onlyAhead = this.waiting.size === this.asking && [...this.waiting.values()].every((speech) => speech.ahead);
    if (onlyAhead) this.end();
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
export async function readyVoice(lang: string, onProgress?: DownloadProgress): Promise<void> {
  const voice = builtInVoice(lang);
  if (!voice) throw new Error(`No built-in voice for ${lang}`);
  await speakerFor(voice, lang).ready(onProgress);
  // What the language's earlier voice said is not played any more.
  if (withEarlierVoice.delete(lang)) sounds.clear();
}

/** The sound of `text` in the language's built-in voice: kept from before, else made. Rejects when the language has none. */
export function soundOf(text: string, lang: string): Promise<Sound> {
  const voice = voiceInUse(lang);
  if (!voice) return Promise.reject(new Error(`No built-in voice for ${lang}`));
  lastAskedAt = Date.now();
  speakerFor(voice, lang).first(text, lang);
  return keptOrMade(voice, text, lang, false);
}

const soundKey = (text: string, lang: string) => `${lang}\u0000${text}`;

function keptOrMade(voice: BuiltInVoice, text: string, lang: string, ahead: boolean): Promise<Sound> {
  const key = soundKey(text, lang);
  const kept = sounds.get(key);
  if (kept) {
    sounds.delete(key);
    sounds.set(key, kept);
    return kept;
  }
  const made = speakerFor(voice, lang).say(text, lang, ahead);
  sounds.set(key, made);
  made.catch(() => sounds.delete(key));
  while (sounds.size > KEPT_SOUNDS) sounds.delete(sounds.keys().next().value!);
  return made;
}

/** When the reader last heard something in a built-in voice (Date.now). */
let lastAskedAt = -Infinity;
/** A reader who listened this lately is likely to listen again: a slow voice that has gone to sleep is started for the next word. */
const STILL_LISTENING_MS = 5 * 60_000;

/** The words to make ahead that are not begun yet, the likeliest first, and the one being made. */
let ahead: Speech[] = [];
let makingAhead: Speech | null = null;

/**
 * Whether sounds may be made ahead now: with the voice that runs because the reader is listening, or by starting a slow
 * voice again for a reader who listened lately. This never downloads a voice, so a reader who does not listen pays
 * nothing, and a language pack that needs the memory is not pushed out.
 */
function mayMakeAhead(voice: BuiltInVoice): boolean {
  if (speaker?.voice.id !== voice.id || someoneWaits()) return false;
  return speaker.running || (voice.engine === 'supertonic' && turnHolder() === null && Date.now() - lastAskedAt < STILL_LISTENING_MS);
}

/**
 * Make the sound of words the reader is likely to ask for next, the likeliest first, so that Listen plays them at once
 * (Supertonic takes about two seconds a word). They are made one at a time, and newer words take the place of those
 * before them, so a reader who moves on quickly leaves no work behind. One already under way is finished first, unless
 * the likeliest of the new ones would have to wait for it and it is not among them.
 */
export function sayAhead(texts: readonly string[], lang: string): void {
  ahead = texts.map((text) => ({ text, lang }));
  const under = makingAhead;
  if (!under) return void makeAhead();
  const likeliestWaits = texts[0] !== undefined && !sounds.has(soundKey(texts[0], lang));
  if (likeliestWaits && !(under.lang === lang && texts.includes(under.text))) speaker?.drop(under.text, under.lang);
}

async function makeAhead(): Promise<void> {
  for (makingAhead = ahead.shift() ?? null; makingAhead; makingAhead = ahead.shift() ?? null) {
    const { text, lang } = makingAhead;
    const voice = voiceInUse(lang);
    if (voice && mayMakeAhead(voice) && (await isStored(voice))) await keptOrMade(voice, text, lang, true).catch(() => undefined);
  }
}
