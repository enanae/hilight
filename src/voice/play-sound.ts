/**
 * Plays what a built-in voice said. One sound at a time: a new one stops the one before.
 *
 * A browser plays a sound a page has made in two ways: straight from its samples (Web Audio), or as a sound file. HiLight
 * uses the first, except in Safari on a Mac. There, one tab of Ane's stopped sounding by Web Audio (27 Dec 2026, Safari
 * 27.0): the samples were right and Safari said they were played, a new AudioContext and a reload did not help, and
 * the same samples were heard as a sound file.
 */
import { thisDevice } from '../device-kind';
import { waveFile } from './wave-file';

export interface Sound {
  samples: Float32Array;
  sampleRate: number;
}

/** One of the two ways to play. */
interface Player {
  /** Ready the way to play while the reader's press is still going on. */
  unlock(): void;
  play(sound: Sound): Promise<void>;
  stop(): void;
}

class SamplePlayer implements Player {
  private readonly context = new AudioContext();
  private playing: AudioBufferSourceNode | null = null;
  /** Counts what was asked to play or to stop, so that a sound that waited for the page's sound to start is not played late. */
  private plays = 0;

  unlock(): void {
    if (this.context.state === 'suspended') void this.context.resume();
  }

  async play({ samples, sampleRate }: Sound): Promise<void> {
    this.stop();
    const mine = this.plays;
    const { context } = this;
    if (context.state === 'suspended') await context.resume();
    if (mine !== this.plays) return;
    const buffer = context.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start();
    this.playing = source;
  }

  stop(): void {
    this.plays++;
    this.playing?.stop();
    this.playing = null;
  }
}

/** Long enough to be a sound file, too short to be waited for. */
const SILENCE: Sound = { samples: new Float32Array(80), sampleRate: 8000 };

class FilePlayer implements Player {
  private readonly element = new Audio();
  private unlocked = false;
  private address: string | null = null;
  /** Counts what was asked to play or to stop: a sound that was stopped before it began is no failure. */
  private plays = 0;

  /** Safari lets an element play later, without a press, once a press has made it play something. */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    this.load(SILENCE);
    this.element.play().catch(() => (this.unlocked = false));
  }

  async play(sound: Sound): Promise<void> {
    this.stop();
    const mine = this.plays;
    this.load(sound);
    try {
      await this.element.play();
    } catch (error) {
      if (mine === this.plays) throw error;
    }
  }

  stop(): void {
    this.plays++;
    this.element.pause();
  }

  private load(sound: Sound): void {
    const before = this.address;
    this.address = URL.createObjectURL(waveFile(sound));
    this.element.src = this.address;
    if (before) URL.revokeObjectURL(before);
  }
}

/** Whether the voices are played as sound files: in Safari on a Mac. Chrome and others there also name Safari, but give no "Version/". */
export const playsAsFile = (userAgent = navigator.userAgent): boolean => thisDevice() === 'Mac' && /Version\/[\d.]+ Safari\//.test(userAgent);

let chosen: Player | null = null;
const player = (): Player => (chosen ??= playsAsFile() ? new FilePlayer() : new SamplePlayer());

/**
 * Ready the page's sound while the reader's press is still going on: Safari lets a page play only after a press has
 * started its sound, and the voice's answer comes later, after the press.
 */
export const unlockAudio = (): void => player().unlock();

/** Stop the sound that plays, and any that waits to. */
export const stopPlaying = (): void => chosen?.stop();

/** Play a sound, stopping the one before. */
export async function play(sound: Sound): Promise<void> {
  unlockAudio();
  await player().play(sound);
}
