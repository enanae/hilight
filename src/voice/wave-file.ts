import type { Sound } from './play-sound';

const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
const LOUDEST = 0x7fff;

/** The sound as a WAV file: one channel, 16 bits a sample. */
export function waveFile({ samples, sampleRate }: Sound): Blob {
  const soundBytes = samples.length * BYTES_PER_SAMPLE;
  const view = new DataView(new ArrayBuffer(HEADER_BYTES + soundBytes));
  const write = (at: number, letters: string) => [...letters].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  write(0, 'RIFF');
  view.setUint32(4, HEADER_BYTES - 8 + soundBytes, true);
  write(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); // The length of this part of the header.
  view.setUint16(20, 1, true); // Plain samples, not compressed.
  view.setUint16(22, 1, true); // One channel.
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * BYTES_PER_SAMPLE, true);
  view.setUint16(32, BYTES_PER_SAMPLE, true);
  view.setUint16(34, BYTES_PER_SAMPLE * 8, true);
  write(36, 'data');
  view.setUint32(40, soundBytes, true);
  samples.forEach((sample, i) => view.setInt16(HEADER_BYTES + i * BYTES_PER_SAMPLE, Math.max(-1, Math.min(1, sample)) * LOUDEST, true));
  return new Blob([view], { type: 'audio/wav' });
}
