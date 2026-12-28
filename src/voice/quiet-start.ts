/** A sample this much quieter than the loudest one is silence. */
const QUIET = 0.02;
/** What is kept before the first sound, in seconds: some words begin with a soft breath, as "h" and "f" do. */
const KEPT_BEFORE = 0.06;

/** The speech without the silence before it: a third of a second in Supertonic, which the reader waited through at every word. */
export function withoutQuietStart(samples: Float32Array, sampleRate: number): Float32Array {
  const loudest = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
  const first = samples.findIndex((sample) => Math.abs(sample) > loudest * QUIET);
  return samples.slice(Math.max(0, first - Math.round(KEPT_BEFORE * sampleRate)));
}
