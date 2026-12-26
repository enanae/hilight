/** Sounds and vibration (Settings → Sounds), kept in localStorage like the other settings. */
import { keptSetting, oneOf, onOrOff } from '../kept-setting';

export const SOUNDS_KEY = 'hilight-sounds';
export const VIBRATION_KEY = 'hilight-vibration';
export const READ_ALOUD_KEY = 'hilight-read-aloud';

/** Off for a new reader: a reading app should not make a sound in a library or on a train that nobody asked for. */
export const soundsOn = keptSetting(SOUNDS_KEY, onOrOff('off'));
/** On for a new reader: only the person holding the phone feels it, and it is kept for two moments (see feedback.ts). */
export const vibrationOn = keptSetting(VIBRATION_KEY, onOrOff('on'));

/** Off for a new reader, as sound is: each word opened is read aloud only for a reader who turned this on. */
export const readsAloud = keptSetting(READ_ALOUD_KEY, onOrOff('off'));


export const LISTEN_VOICE_KEY = 'hilight-listen-voice';

/**
 * Which voice Listen uses where both could (Ane, 17 Dec 2026: HiLight's "sounds better than my on device model"): the
 * device's own, or HiLight's built-in one. The device's for a new reader, since it needs no download. Where the
 * device has no voice of its own for the language, HiLight's is used whatever this says.
 */
export type ListenVoice = 'device' | 'hilight';
export const listenVoiceChoice = keptSetting(LISTEN_VOICE_KEY, oneOf<ListenVoice>(['device', 'hilight'], 'device'));

