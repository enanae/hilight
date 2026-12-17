/** Sounds and vibration (Settings → Sounds), kept in localStorage like the other settings. */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

export const SOUNDS_KEY = 'hilight-sounds';
export const VIBRATION_KEY = 'hilight-vibration';
export const READ_ALOUD_KEY = 'hilight-read-aloud';

/** Off for a new reader: a reading app should not make a sound in a library or on a train that nobody asked for. */
export const soundsOn = signal(readStored(SOUNDS_KEY) === 'on');
/** On for a new reader: only the person holding the phone feels it, and it is kept for two moments (see feedback.ts). */
export const vibrationOn = signal(readStored(VIBRATION_KEY) !== 'off');

/** Off for a new reader, as sound is: each word opened is read aloud only for a reader who turned this on. */
export const readsAloud = signal(readStored(READ_ALOUD_KEY) === 'on');

effect(() => void writeStored(SOUNDS_KEY, soundsOn.value ? 'on' : 'off'));
effect(() => void writeStored(VIBRATION_KEY, vibrationOn.value ? 'on' : 'off'));
effect(() => void writeStored(READ_ALOUD_KEY, readsAloud.value ? 'on' : 'off'));

export const LISTEN_VOICE_KEY = 'hilight-listen-voice';

/**
 * Which voice Listen uses where both could (Ane, 17 Dec 2026: HiLight's "sounds better than my on device model"): the
 * device's own, or HiLight's built-in one. The device's for a new reader, since it needs no download. Where the
 * device has no voice of its own for the language, HiLight's is used whatever this says.
 */
export type ListenVoice = 'device' | 'hilight';
export const listenVoiceChoice = signal<ListenVoice>(readStored(LISTEN_VOICE_KEY) === 'hilight' ? 'hilight' : 'device');

effect(() => void writeStored(LISTEN_VOICE_KEY, listenVoiceChoice.value));
