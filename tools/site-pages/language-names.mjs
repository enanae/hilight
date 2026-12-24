// Each reading language by its English name, for the site pages.
export const ENGLISH_NAMES = {
  es: 'Spanish', pt: 'Portuguese', da: 'Danish', zh: 'Chinese', it: 'Italian', fr: 'French', ru: 'Russian', sv: 'Swedish', nb: 'Norwegian',
  vi: 'Vietnamese', de: 'German', ko: 'Korean', fi: 'Finnish', ja: 'Japanese', hi: 'Hindi', pl: 'Polish', nl: 'Dutch', th: 'Thai',
  ar: 'Arabic', en: 'English', tr: 'Turkish', id: 'Indonesian', uk: 'Ukrainian',
};

/** Names in a sentence: "Spanish, Portuguese and Danish". */
export function list(names) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Each reading language by its own name. */
export const NATIVE_NAMES = {
  es: 'Español', pt: 'Português', da: 'Dansk', zh: '中文', it: 'Italiano', fr: 'Français', ru: 'Русский', sv: 'Svenska', nb: 'Norsk',
  vi: 'Tiếng Việt', de: 'Deutsch', ko: '한국어', fi: 'Suomi', ja: '日本語', hi: 'हिन्दी', pl: 'Polski', nl: 'Nederlands', th: 'ไทย',
  ar: 'العربية', en: 'English', tr: 'Türkçe', id: 'Bahasa Indonesia', uk: 'Українська',
};
