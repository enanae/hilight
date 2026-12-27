/**
 * Plays the app's few short sounds with Web Audio: recordings of a soft
 * marker, a pencil and a page (CC0, from Freesound; see Help > Credits),
 * softened when they were made (two low-pass filters at 800 Hz and a 35 ms
 * fade in) and stored next to this file, each under 3 KB. Small enough for
 * the build to put them inside the script, so they work offline.
 *
 * On an iPhone the sounds follow the ring/silent switch and mix with music
 * or a podcast playing elsewhere instead of stopping it (the "ambient" audio
 * session). Nothing here throws: a sound that cannot play is left out.
 */
import { mixWithOtherApps } from './audio-session';
import pageUrl from './clips/page.mp3?url';
import strokeUrl from './clips/stroke.mp3?url';
import tickUrl from './clips/tick.mp3?url';
import touchUrl from './clips/touch.mp3?url';

export type Clip = 'stroke' | 'tick' | 'touch' | 'page';

/**
 * Each file is stored at full scale; `gain` brings it back to the loudness it had on the samples page
 * the sounds were chosen on (https://claude.ai/artifact/Fp9UJgHqpv5CzHHhT4tnRD, "Softest", no tone).
 */
const CLIPS: Record<Clip, { url: string; gain: number }> = {
  stroke: { url: strokeUrl, gain: 0.029 },
  tick: { url: tickUrl, gain: 0.115 },
  touch: { url: touchUrl, gain: 0.242 },
  page: { url: pageUrl, gain: 0.288 },
};

export interface PlayOptions {
  /** The part of the clip to play, from its start: 1 is all of it. */
  share?: number;
  /** Playback speed: below 1 is slower and lower. */
  rate?: number;
  /** Seconds to wait before it starts. */
  delay?: number;
}

/** Each play is a little faster or slower (up to 3 %), so the same mark twice does not sound copied. */
const VARIATION = 0.03;
/** A clip cut short ends with a fade this long instead of a click. */
const FADE_SECONDS = 0.04;

let context: AudioContext | null = null;
const buffers = new Map<Clip, Promise<AudioBuffer | null>>();

/** Fetch and decode every clip, so the first sound is not late. */
export function preloadClips(): void {
  const audio = audioContext();
  if (audio) for (const clip of Object.keys(CLIPS) as Clip[]) bufferOf(audio, clip);
}

export async function playClip(clip: Clip, { share = 1, rate = 1, delay = 0 }: PlayOptions = {}): Promise<void> {
  const audio = audioContext();
  if (!audio) return;
  // Resumed while the reader's tap is still being handled: browsers start audio only then.
  if (audio.state !== 'running') void audio.resume().catch(() => undefined);
  if (buffers.size === 0) preloadClips();
  const buffer = await bufferOf(audio, clip);
  if (!buffer) return;
  const speed = rate * (1 - VARIATION + 2 * VARIATION * Math.random());
  const length = (buffer.duration * Math.min(1, Math.max(0, share))) / speed;
  const start = audio.currentTime + delay;
  const source = audio.createBufferSource();
  const volume = audio.createGain();
  source.buffer = buffer;
  source.playbackRate.value = speed;
  volume.gain.setValueAtTime(CLIPS[clip].gain, start);
  volume.gain.setValueAtTime(CLIPS[clip].gain, start + Math.max(0, length - FADE_SECONDS));
  volume.gain.linearRampToValueAtTime(0, start + length);
  source.connect(volume).connect(audio.destination);
  source.start(start);
  source.stop(start + length);
}

function audioContext(): AudioContext | null {
  if (context) return context;
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  mixWithOtherApps();
  const made = new Context();
  // Put to rest while another app or tab is open, and woken by the next sound: left running, Safari can lose its sound
  // for good (webkit.org/b/276687).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void made.suspend().catch(() => undefined);
  });
  context = made;
  return context;
}

function bufferOf(audio: AudioContext, clip: Clip): Promise<AudioBuffer | null> {
  let pending = buffers.get(clip);
  if (!pending) {
    pending = fetch(CLIPS[clip].url)
      .then((response) => response.arrayBuffer())
      .then((bytes) => audio.decodeAudioData(bytes))
      .catch(() => null);
    buffers.set(clip, pending);
  }
  return pending;
}
