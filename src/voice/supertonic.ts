/**
 * Supertonic 3 (Supertone Inc.): one model that speaks 31 languages, used for those with no Piper voice we may share
 * (Korean, Japanese, Arabic, Hindi, Italian), and for Finnish, where the Piper voice reads single words badly. It reads
 * letters directly, with no pronunciation step: the text's characters go in with the language's name around them, four
 * small models turn them into speech in eight steps.
 * Follows Supertone's own web example (MIT), with the files as sherpa-onnx packs them: the character table and the
 * ten voices as binary files. Runs in the voice worker (voice.worker.ts).
 */
import type * as Ort from 'onnxruntime-web/wasm';
import { primaryLanguage } from '../languages/primary-language';

/** The parts of tts.json that speaking needs. */
export interface SupertonicConfig {
  ae: { sample_rate: number; base_chunk_size: number };
  ttl: { chunk_compress_factor: number; latent_dim: number };
}

/** The four models, in the order the files list them. */
export interface SupertonicSessions {
  durationPredictor: Ort.InferenceSession;
  textEncoder: Ort.InferenceSession;
  vectorEstimator: Ort.InferenceSession;
  vocoder: Ort.InferenceSession;
}

/** How many refining steps make the sound: Ane heard two (the quickest) and found it not good enough (17 Dec). */
const STEPS = 8;
const SPEED = 1;

/**
 * Which of the ten voices reads a language: the first, except in Finnish, where Ane chose a man's voice after hearing two
 * Supertonic, two Kokkoro and the Piper voice side by side (28 Dec 2026).
 */
const FIRST_SPEAKER = 0;
const SPEAKERS: Readonly<Record<string, number>> = { fi: 7 };
export const speakerOf = (lang: string): number => SPEAKERS[primaryLanguage(lang)] ?? FIRST_SPEAKER;

/** One of the ten voices: the two tensors that give it its sound. */
interface Style {
  ttl: Ort.Tensor;
  dp: Ort.Tensor;
}

/**
 * The voice `index` from voice.bin: six 64-bit numbers giving the shapes of the two tables (voices × 50 × 256 and
 * voices × 8 × 16), then the first table's numbers for every voice, then the second's.
 */
export function readStyle(ort: typeof Ort, bytes: ArrayBuffer, index: number): Style {
  const dims = Array.from(new BigInt64Array(bytes, 0, 6), Number);
  const [voices, ttlRows, ttlColumns, , dpRows, dpColumns] = dims as [number, number, number, number, number, number];
  if (index >= voices) throw new Error(`voice.bin holds ${voices} voices`);
  const ttlSize = ttlRows * ttlColumns;
  const dpSize = dpRows * dpColumns;
  const ttlStart = 48 + index * ttlSize * 4;
  const dpStart = 48 + voices * ttlSize * 4 + index * dpSize * 4;
  return {
    ttl: new ort.Tensor('float32', new Float32Array(bytes.slice(ttlStart, ttlStart + ttlSize * 4)), [1, ttlRows, ttlColumns]),
    dp: new ort.Tensor('float32', new Float32Array(bytes.slice(dpStart, dpStart + dpSize * 4)), [1, dpRows, dpColumns]),
  };
}

const REPLACEMENTS: [string, string][] = [
  ['–', '-'],
  ['‑', '-'],
  ['—', '-'],
  ['_', ' '],
  ['\u201C', '"'],
  ['\u201D', '"'],
  ['\u2018', "'"],
  ['\u2019', "'"],
  ['´', "'"],
  ['`', "'"],
  ['[', ' '],
  [']', ' '],
  ['|', ' '],
  ['/', ' '],
  ['#', ' '],
  ['→', ' '],
  ['←', ' '],
];

/** The text as the model was trained to read it (Supertone's preprocessText): plain marks, ending in a stop, in its language's tags. */
export function prepareText(text: string, lang: string): string {
  let prepared = text.normalize('NFKD').replace(/\p{Extended_Pictographic}/gu, '');
  for (const [from, to] of REPLACEMENTS) prepared = prepared.replaceAll(from, to);
  prepared = prepared
    .replace(/[♥☆♡©\\]/g, '')
    .replace(/ ([,.!?;:'])/g, '$1')
    .replace(/"{2,}/g, '"')
    .replace(/'{2,}/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!/[.!?;:,'")\]}…。」』】〉》›»]$/.test(prepared)) prepared += '.';
  return `<${lang}>${prepared}</${lang}>`;
}

/** Numbers from the standard normal distribution (Box-Muller), the noise the sound is refined from. */
function noise(length: number): Float32Array {
  const values = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const u = Math.max(0.0001, Math.random());
    values[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
  }
  return values;
}

export class SupertonicVoice {
  /** The voices that have spoken, by their number: read from `voices` when a language first needs them. */
  private readonly styles = new Map<number, Style>();

  constructor(
    private readonly ort: typeof Ort,
    private readonly sessions: SupertonicSessions,
    private readonly config: SupertonicConfig,
    /** For each character code below 65,536, its number for the model, or -1. */
    private readonly characters: Int32Array,
    private readonly voices: ArrayBuffer,
  ) {}

  private styleFor(lang: string): Style {
    const speaker = speakerOf(lang);
    const style = this.styles.get(speaker) ?? readStyle(this.ort, this.voices, speaker);
    this.styles.set(speaker, style);
    return style;
  }

  get sampleRate(): number {
    return this.config.ae.sample_rate;
  }

  /** `onStep` hears how far the speech has got, for measuring (the iPhone probe). */
  async say(text: string, lang: string, onStep?: (step: string) => void | Promise<void>): Promise<Float32Array> {
    const { ort, sessions, config } = this;
    const style = this.styleFor(lang);
    const prepared = prepareText(text, lang);
    const codes = Array.from(prepared, (character) => this.characters[character.codePointAt(0)!] ?? -1);
    const textIds = new ort.Tensor('int64', BigInt64Array.from(codes, BigInt), [1, codes.length]);
    const textMask = new ort.Tensor('float32', new Float32Array(codes.length).fill(1), [1, 1, codes.length]);

    const { duration } = await sessions.durationPredictor.run({ text_ids: textIds, style_dp: style.dp, text_mask: textMask });
    const seconds = (duration!.data as Float32Array)[0]! / SPEED;
    await onStep?.(`duration ${seconds.toFixed(2)} s`);
    const { text_emb: textEmbedding } = await sessions.textEncoder.run({ text_ids: textIds, style_ttl: style.ttl, text_mask: textMask });

    await onStep?.('text read');
    const samples = Math.floor(seconds * config.ae.sample_rate);
    const chunk = config.ae.base_chunk_size * config.ttl.chunk_compress_factor;
    const frames = Math.ceil(samples / chunk);
    const channels = config.ttl.latent_dim * config.ttl.chunk_compress_factor;
    let latent = noise(channels * frames);
    const latentMask = new ort.Tensor('float32', new Float32Array(frames).fill(1), [1, 1, frames]);
    const totalStep = new ort.Tensor('float32', Float32Array.of(STEPS), [1]);
    for (let step = 0; step < STEPS; step++) {
      const { denoised_latent: denoised } = await sessions.vectorEstimator.run({
        noisy_latent: new ort.Tensor('float32', latent, [1, channels, frames]),
        text_emb: textEmbedding!,
        style_ttl: style.ttl,
        latent_mask: latentMask,
        text_mask: textMask,
        current_step: new ort.Tensor('float32', Float32Array.of(step), [1]),
        total_step: totalStep,
      });
      latent = denoised!.data as Float32Array;
      await onStep?.(`step ${step + 1} of ${STEPS}`);
    }
    const { wav_tts: wave } = await sessions.vocoder.run({ latent: new ort.Tensor('float32', latent, [1, channels, frames]) });
    return (wave!.data as Float32Array).slice(0, samples);
  }
}
