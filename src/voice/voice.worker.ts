/**
 * The built-in voice, in a worker of its own (see built-in-voice.ts): making speech takes from a tenth of a second
 * (Piper) to a few seconds (Supertonic) of steady work, which would freeze the page.
 *
 * Messages in: { type: 'load', engine, files, engineFiles } once, with the downloaded bytes (transferred, not copied);
 * then { type: 'say', id, text, lang }.
 * Messages out: { type: 'loaded' } or { type: 'failed', message }; { type: 'said', id, samples, sampleRate } (the
 * samples transferred) or { type: 'failed', id, message }.
 */
import * as ort from 'onnxruntime-web/wasm';
import { Phonemizer, PiperVoice, type PiperConfig } from './piper';
import { SupertonicVoice, type SupertonicConfig } from './supertonic';
import type { VoiceEngine } from './voice-table';

export interface VoiceLoadRequest {
  type: 'load';
  engine: VoiceEngine;
  /** The voice's files, by name. */
  files: Record<string, ArrayBuffer>;
  /** ONNX Runtime's WebAssembly, and for Piper espeak-ng's program and data. */
  engineFiles: { runtime: ArrayBuffer; phonemizer?: ArrayBuffer; phonemizerData?: ArrayBuffer };
}

export interface VoiceSayRequest {
  type: 'say';
  id: number;
  text: string;
  lang: string;
}

export type VoiceReply = { type: 'loaded' } | { type: 'said'; id: number; samples: Float32Array; sampleRate: number } | { type: 'failed'; id?: number; message: string };

interface Speaker {
  sampleRate: number;
  say(text: string, lang: string): Promise<Float32Array>;
}

let speaker: Speaker | null = null;

const reply = (message: VoiceReply, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(message, transfer);

const decodeJson = <T>(bytes: ArrayBuffer): T => JSON.parse(new TextDecoder().decode(bytes)) as T;

/** One file of the voice, by the end of its name. */
function file(files: Record<string, ArrayBuffer>, ending: string): ArrayBuffer {
  const name = Object.keys(files).find((key) => key.endsWith(ending));
  if (!name) throw new Error(`The voice has no ${ending} file`);
  return files[name]!;
}

const session = (bytes: ArrayBuffer) => ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });

async function load({ engine, files, engineFiles }: VoiceLoadRequest): Promise<Speaker> {
  // One thread: the site sends no cross-origin isolation headers, which threads need.
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmBinary = engineFiles.runtime;
  if (engine === 'piper') {
    if (!engineFiles.phonemizer || !engineFiles.phonemizerData) throw new Error('Piper needs espeak-ng');
    const phonemizer = await Phonemizer.create({ wasm: engineFiles.phonemizer, data: engineFiles.phonemizerData });
    const voice = new PiperVoice(ort, await session(file(files, '.onnx')), decodeJson<PiperConfig>(file(files, '.onnx.json')), phonemizer);
    return { sampleRate: voice.sampleRate, say: (text) => voice.say(text) };
  }
  const voice = new SupertonicVoice(
    ort,
    {
      durationPredictor: await session(file(files, 'duration_predictor.int8.onnx')),
      textEncoder: await session(file(files, 'text_encoder.int8.onnx')),
      vectorEstimator: await session(file(files, 'vector_estimator.int8.onnx')),
      vocoder: await session(file(files, 'vocoder.int8.onnx')),
    },
    decodeJson<SupertonicConfig>(file(files, 'tts.json')),
    new Int32Array(file(files, 'unicode_indexer.bin')),
    file(files, 'voice.bin'),
  );
  return { sampleRate: voice.sampleRate, say: (text, lang) => voice.say(text, lang) };
}

self.onmessage = async (event: MessageEvent<VoiceLoadRequest | VoiceSayRequest>) => {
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
  try {
    if (!speaker) throw new Error('The voice is not loaded');
    const samples = await speaker.say(request.text, request.lang);
    reply({ type: 'said', id: request.id, samples, sampleRate: speaker.sampleRate }, [samples.buffer]);
  } catch (error) {
    reply({ type: 'failed', id: request.id, message: error instanceof Error ? error.message : String(error) });
  }
};
