/** Sounds and vibration (Settings → Sounds), kept in localStorage like the other settings. */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

export const SOUNDS_KEY = 'hilight-sounds';
export const VIBRATION_KEY = 'hilight-vibration';

/** Off for a new reader: a reading app should not make a sound in a library or on a train that nobody asked for. */
export const soundsOn = signal(readStored(SOUNDS_KEY) === 'on');
/** On for a new reader: only the person holding the phone feels it, and it is kept for two moments (see feedback.ts). */
export const vibrationOn = signal(readStored(VIBRATION_KEY) !== 'off');

effect(() => void writeStored(SOUNDS_KEY, soundsOn.value ? 'on' : 'off'));
effect(() => void writeStored(VIBRATION_KEY, vibrationOn.value ? 'on' : 'off'));
