/**
 * A Piper voice (one small model per language, rhasspy/piper): the text is turned into the voice's sounds by
 * espeak-ng (piper-phonemize, built to WebAssembly), then the model turns those into speech. Runs in the voice
 * worker (voice.worker.ts).
 */
import type * as Ort from 'onnxruntime-web/wasm';
import createPiperPhonemize from '@diffusionstudio/piper-wasm/build/piper_phonemize.js';

/** The parts of a Piper voice's .onnx.json that speaking needs. */
export interface PiperConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  speaker_id_map?: Record<string, number>;
}

interface PhonemizeModule {
  callMain(args: string[]): number;
}

/** espeak-ng's program and its data for every language, both downloaded once and kept by the voice worker. */
export interface PhonemizerFiles {
  wasm: ArrayBuffer;
  data: ArrayBuffer;
}

/**
 * Turns text into a Piper voice's sound numbers. One program is made and asked again for each text: making a new one
 * each time (as Piper's own web demo does) copies its 18 MB of language data each time, and memory grew by about
 * 60 MB a word in testing.
 */
export class Phonemizer {
  private line: string | null = null;

  private constructor(private readonly program: PhonemizeModule) {}

  static async create(files: PhonemizerFiles): Promise<Phonemizer> {
    let phonemizer: Phonemizer | null = null;
    const program = (await createPiperPhonemize({
      wasmBinary: files.wasm,
      // The language data is handed over rather than fetched again by the program.
      getPreloadedPackage: () => files.data,
      locateFile: (name: string) => name,
      print: (line: string) => {
        if (phonemizer) phonemizer.line = line;
      },
      printErr: () => {},
    })) as PhonemizeModule;
    phonemizer = new Phonemizer(program);
    return phonemizer;
  }

  /** The sound numbers of `text` as the espeak-ng voice named says it. */
  ids(text: string, espeakVoice: string): number[] {
    this.line = null;
    this.program.callMain(['-l', espeakVoice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
    if (this.line === null) throw new Error(`Could not turn "${text}" into sounds`);
    return (JSON.parse(this.line) as { phoneme_ids: number[] }).phoneme_ids;
  }
}

/** One Piper voice, ready to speak. */
export class PiperVoice {
  constructor(
    private readonly ort: typeof Ort,
    private readonly session: Ort.InferenceSession,
    private readonly config: PiperConfig,
    private readonly phonemizer: Phonemizer,
  ) {}

  get sampleRate(): number {
    return this.config.audio.sample_rate;
  }

  async say(text: string): Promise<Float32Array> {
    const { ort, config } = this;
    const ids = this.phonemizer.ids(text, config.espeak.voice);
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
