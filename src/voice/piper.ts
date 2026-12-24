/**
 * A Piper voice (one small model per language, rhasspy/piper): the text is turned into the voice's sounds by
 * espeak-ng (piper-phonemize, built to WebAssembly), then the model turns those into speech. Runs in the voice
 * worker (voice.worker.ts).
 */
import type * as Ort from 'onnxruntime-web/wasm';
import createPiperPhonemize from '@diffusionstudio/piper-wasm/build/piper_phonemize.js';
import { withStress, type StressList } from './stress';

/** The parts of a Piper voice's .onnx.json that speaking needs. */
export interface PiperConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  speaker_id_map?: Record<string, number>;
  /** The number the model knows each sound by. */
  phoneme_id_map: Record<string, number[]>;
}

interface PhonemizeModule {
  callMain(args: string[]): number;
}

/** espeak-ng's program and its data for every language, both downloaded once and kept by the voice worker. */
export interface PhonemizerFiles {
  wasm: ArrayBuffer;
  data: ArrayBuffer;
}

/** What espeak-ng makes of a text: its sounds, and their numbers in a Piper voice of today's size. */
interface Phonemes {
  phonemes: string[];
  phoneme_ids: number[];
}

/**
 * How much of its 64 KB stack the program keeps after each text, about: it never gives it back, and once the stack was
 * full it failed (after 141 words, or 28 paragraphs of 720 letters, in every language; measured 24 Dec 2026).
 */
const STACK_PER_TEXT = 460;
const STACK_PER_BYTE = 2.7;
/** A new program is made before more than this is used: half the stack, so that the program always has room to work. */
const STACK_TO_USE = 32_768;

/**
 * Turns text into sounds. One program is asked again for text after text: making a new one each time (as Piper's own web
 * demo does) copies its 18 MB of language data each time, and memory grew by about 60 MB a word in testing. It is only
 * replaced when its stack is half used, every 60 words or so.
 */
export class Phonemizer {
  private line: string | null = null;
  private program: PhonemizeModule | null = null;
  private stackUsed = 0;

  private constructor(private readonly files: PhonemizerFiles) {}

  static async create(files: PhonemizerFiles): Promise<Phonemizer> {
    const phonemizer = new Phonemizer(files);
    await phonemizer.renew();
    return phonemizer;
  }

  private async renew(): Promise<PhonemizeModule> {
    // Let go of first, so that the browser can take its memory back while the next one starts.
    this.program = null;
    this.program = (await createPiperPhonemize({
      wasmBinary: this.files.wasm,
      // The language data is handed over rather than fetched again by the program.
      getPreloadedPackage: () => this.files.data,
      locateFile: (name: string) => name,
      print: (line: string) => {
        this.line = line;
      },
      printErr: () => {},
    })) as PhonemizeModule;
    this.stackUsed = 0;
    return this.program;
  }

  /** The sounds of `text` as the espeak-ng voice named says it. A program that fails is replaced and asked once more. */
  async phonemes(text: string, espeakVoice: string): Promise<Phonemes> {
    const stack = STACK_PER_TEXT + STACK_PER_BYTE * new TextEncoder().encode(text).length;
    const program = this.program && this.stackUsed + stack <= STACK_TO_USE ? this.program : await this.renew();
    this.stackUsed += stack;
    try {
      return this.ask(program, text, espeakVoice);
    } catch {
      return this.ask(await this.renew(), text, espeakVoice);
    }
  }

  private ask(program: PhonemizeModule, text: string, espeakVoice: string): Phonemes {
    this.line = null;
    program.callMain(['-l', espeakVoice, '--input', JSON.stringify([{ text: withoutMarksReadOut(text) }]), '--espeak_data', '/espeak-ng-data']);
    if (this.line === null) throw new Error(`Could not turn "${text}" into sounds`);
    return JSON.parse(this.line) as Phonemes;
  }
}

/**
 * The text without quotation marks and "…": espeak-ng reads some of them out by name ("open quotes" for « in Ukrainian and
 * Polish), runs the words around "…" into one, and in Russian ran out of memory after a text with “ in it.
 */
export function withoutMarksReadOut(text: string): string {
  return text.replace(/[«»„“”"]/gu, '').replace(/…|\.{3}/gu, ' ');
}

/** The numbers a Piper model reads: a start, each sound followed by a pause, and an end. Sounds the voice lacks are left out. */
export function soundNumbers(sounds: readonly string[], numbers: Record<string, number[]>): number[] {
  const [start, pause, end] = [numbers['^']!, numbers['_']!, numbers['$']!];
  return [...start, ...pause, ...sounds.flatMap((sound) => (numbers[sound] ? [...numbers[sound], ...pause] : [])), ...end];
}

/** One Piper voice, ready to speak. */
export class PiperVoice {
  constructor(
    private readonly ort: typeof Ort,
    private readonly session: Ort.InferenceSession,
    private readonly config: PiperConfig,
    private readonly phonemizer: Phonemizer,
    /** For a voice that comes with a list of stressed vowels (stress.ts). */
    private readonly stress: StressList | null = null,
  ) {}

  get sampleRate(): number {
    return this.config.audio.sample_rate;
  }

  private async numbersOf(text: string): Promise<number[]> {
    const { phonemes, phoneme_ids } = await this.phonemizer.phonemes(text, this.config.espeak.voice);
    return this.stress ? soundNumbers(withStress(text, phonemes, this.stress), this.config.phoneme_id_map) : phoneme_ids;
  }

  async say(text: string): Promise<Float32Array> {
    const { ort, config } = this;
    const ids = await this.numbersOf(text);
    const feeds: Record<string, Ort.Tensor> = {
      input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(ids.length)), [1]),
      scales: new ort.Tensor('float32', Float32Array.of(config.inference.noise_scale, config.inference.length_scale, config.inference.noise_w), [3]),
    };
    if (Object.keys(config.speaker_id_map ?? {}).length > 0) feeds.sid = new ort.Tensor('int64', BigInt64Array.of(0n), [1]);
    const { output } = await this.session.run(feeds);
    // A copy, so the worker can hand it to the page whole.
    return (output!.data as Float32Array).slice();
  }
}
