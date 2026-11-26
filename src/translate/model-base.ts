/**
 * Where the on-device translation models are fetched from: the build-time
 * variable VITE_TRANSLATION_MODELS (see README, "Sentence translation").
 * Kept apart from the model table so that asking costs the main bundle nothing.
 */

/** The base address of the model files, ending in '/', or '' when none is set (on-device translation is then off). */
export function modelBase(): string {
  const raw = (import.meta.env.VITE_TRANSLATION_MODELS as string | undefined)?.trim() ?? '';
  if (!raw) return '';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

/**
 * The model keys the host has ("esen", "ennb" ...), from VITE_TRANSLATION_PAIRS
 * (comma-separated); null when it is not set, meaning every model in the table.
 */
export function hostedPairs(): Set<string> | null {
  const raw = (import.meta.env.VITE_TRANSLATION_PAIRS as string | undefined)?.trim() ?? '';
  return raw ? new Set(raw.split(',').map((key) => key.trim()).filter(Boolean)) : null;
}
