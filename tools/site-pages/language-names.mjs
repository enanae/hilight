// Each reading language by its English name, for the site pages.
export const ENGLISH_NAMES = {
  es: 'Spanish', pt: 'Portuguese', da: 'Danish', zh: 'Chinese', it: 'Italian', fr: 'French', ru: 'Russian', sv: 'Swedish', nb: 'Norwegian',
  vi: 'Vietnamese', de: 'German', ko: 'Korean', fi: 'Finnish', ja: 'Japanese', hi: 'Hindi', pl: 'Polish', nl: 'Dutch', th: 'Thai',
  ar: 'Arabic', en: 'English', tr: 'Turkish',
};

/** Names in a sentence: "Spanish, Portuguese and Danish". */
export function list(names) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
