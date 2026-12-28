/**
 * The built-in voice, in a worker of its own (see built-in-voice.ts): making speech takes from a tenth of a second
 * (Piper) to a few seconds (Supertonic) of steady work, which would freeze the page.
 *
 * Messages in: { type: 'load', engine, cache, files, engineFiles } once: the voice's files, which the worker reads from
 * the cache one at a time (or their bytes, transferred, for any the device could not store); then
 * { type: 'say', id, text, lang, ahead } for a word asked for or made ahead, { type: 'first', text, lang } when the reader
 * asks for a word that is being made ahead, and { type: 'drop', text, lang } when one made ahead is no longer needed.
 * Messages out: { type: 'loaded' } or { type: 'failed', message }; { type: 'said', id, samples, sampleRate } (the
 * samples transferred) or { type: 'failed', id, message }.
 */
import * as ort from 'onnxruntime-web/wasm';
import { Phonemizer, PiperVoice, type PiperConfig } from './piper';
import { withoutQuietStart } from './quiet-start';
import { SpeechTurns } from './speech-turns';
import { readStressList } from './stress';
import { SupertonicVoice, type SupertonicConfig } from './supertonic';
import type { VoiceEngine } from './voice-table';

/** One of the voice's files: where it is kept, or its bytes when the device could not keep it. */
export interface VoiceFile {
  name: string;
  url: string;
  size: number;
  bytes?: ArrayBuffer;
}

export interface VoiceLoadRequest {
  type: 'load';
  engine: VoiceEngine;
  /** The cache the files are kept in. */
  cache: string;
  files: VoiceFile[];
  /** ONNX Runtime's WebAssembly, and for Piper espeak-ng's program and data. */
  engineFiles: { runtime: ArrayBuffer; phonemizer?: ArrayBuffer; phonemizerData?: ArrayBuffer };
}

export interface VoiceSayRequest {
  type: 'say';
  id: number;
  text: string;
  lang: string;
  /** Made ahead: the reader has not asked for it yet. */
  ahead: boolean;
}

/** The reader asked for something that is being made ahead ('first'), or is not likely to ask for it any more ('drop'). */
export type VoiceAheadRequest = { type: 'first'; text: string; lang: string } | { type: 'drop'; text: string; lang: string };

export type VoiceReply = { type: 'loaded' } | { type: 'loading'; step: string } | { type: 'said'; id: number; samples: Float32Array; sampleRate: number } | { type: 'failed'; id?: number; message: string };

interface Speaker {
  sampleRate: number;
  say(text: string, lang: string, onStep?: (step: string) => Promise<void>): Promise<Float32Array>;
}

let speaker: Speaker | null = null;
const turns = new SpeechTurns();

const reply = (message: VoiceReply, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(message, transfer);

/**
 * The voice's files, read one at a time and let go of once used. An iPhone closes a page that holds too much (Ane's
 * Korean book, 17 Dec 2026), and HiLight's big voice is 145 MB of files that become a few hundred MB once loaded, so
 * no file is held longer than it takes to load it.
 */
class VoiceFiles {
  private cache: Promise<Cache> | null = null;

  constructor(
    private readonly cacheName: string,
    private readonly files: VoiceFile[],
  ) {}

  has(name: string): boolean {
    return this.files.some((file) => file.name === name);
  }

  /** The bytes of the file whose name ends with `ending`: passed in, else read from the cache. */
  async take(ending: string): Promise<ArrayBuffer> {
    const file = this.files.find((entry) => entry.name.endsWith(ending));
    if (!file) throw new Error(`The voice has no ${ending} file`);
    if (file.bytes) {
      const { bytes } = file;
      delete file.bytes;
      return bytes;
    }
    this.cache ??= caches.open(this.cacheName);
    const kept = await (await this.cache).match(file.url);
    const bytes = await kept?.arrayBuffer();
    if (bytes?.byteLength !== file.size) throw new Error(`The voice's file ${file.name} is not on this device`);
    return bytes;
  }

  async json<T>(ending: string): Promise<T> {
    return JSON.parse(new TextDecoder().decode(await this.take(ending))) as T;
  }
}

const session = (bytes: ArrayBuffer) => ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });


/**
 * Supertonic's four models, largest first: ONNX Runtime copies a model into its memory to read it and frees the copy
 * after, so the smaller ones that follow fit into the room the largest one left (209 MB of engine memory in all, not
 * 245 as in file order; measured 18 Dec 2026).
 */
const SUPERTONIC_MODELS = ['vector_estimator', 'text_encoder', 'vocoder', 'duration_predictor'] as const;

const STRESS_FILE = 'stress.txt';

/** The stressed vowels that come with the voice, or null: most voices have none (stress.ts). */
const stressList = async (files: VoiceFiles) => (files.has(STRESS_FILE) ? readStressList(new TextDecoder().decode(await files.take(STRESS_FILE))) : null);

async function load({ engine, cache, files: list, engineFiles }: VoiceLoadRequest): Promise<Speaker> {
  // One thread: the site sends no cross-origin isolation headers, which threads need.
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = engineFiles.runtime;
  const files = new VoiceFiles(cache, list);
  if (engine === 'piper') {
    if (!engineFiles.phonemizer || !engineFiles.phonemizerData) throw new Error('Piper needs espeak-ng');
    const phonemizer = await Phonemizer.create({ wasm: engineFiles.phonemizer, data: engineFiles.phonemizerData });
    const voice = new PiperVoice(ort, await session(await files.take('.onnx')), await files.json<PiperConfig>('.onnx.json'), phonemizer, await stressList(files));
    return { sampleRate: voice.sampleRate, say: (text) => voice.say(text) };
  }
  const models: Partial<Record<(typeof SUPERTONIC_MODELS)[number], ort.InferenceSession>> = {};
  for (const model of SUPERTONIC_MODELS) {
    models[model] = await session(await files.take(`${model}.int8.onnx`));
    reply({ type: 'loading', step: `loaded ${model}` });
  }
  const voice = new SupertonicVoice(
    ort,
    { durationPredictor: models.duration_predictor!, textEncoder: models.text_encoder!, vectorEstimator: models.vector_estimator!, vocoder: models.vocoder! },
    await files.json<SupertonicConfig>('tts.json'),
    new Int32Array(await files.take('unicode_indexer.bin')),
    await files.take('voice.bin'),
  );
  return { sampleRate: voice.sampleRate, say: (text, lang, onStep) => voice.say(text, lang, onStep) };
}

self.onmessage = async (event: MessageEvent<VoiceLoadRequest | VoiceSayRequest | VoiceAheadRequest>) => {
  const request = event.data;
  if (request.type === 'load') {
    try {
      speaker = await load(request);
      reply({ type: 'loaded' });
    } catch (error) {
      reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) });
    }
    return;
  }
  if (request.type === 'first') return turns.askFor(request);
  if (request.type === 'drop') return turns.drop(request);
  turns.begin(request, request.ahead);
  try {
    await turns.turnOf(request);
    if (!speaker) throw new Error('The voice is not loaded');
    const speech = await speaker.say(request.text, request.lang, (step) => {
      reply({ type: 'loading', step });
      return turns.turnOf(request);
    });
    const samples = withoutQuietStart(speech, speaker.sampleRate);
    reply({ type: 'said', id: request.id, samples, sampleRate: speaker.sampleRate }, [samples.buffer]);
  } catch (error) {
    reply({ type: 'failed', id: request.id, message: error instanceof Error ? error.message : String(error) });
  } finally {
    turns.end(request);
  }
};
