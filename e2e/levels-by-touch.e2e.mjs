/** Levels given by touch, on a phone, are the levels shown and saved, in every language (lib/levels-agree.mjs). */
import { inEveryLanguage, wrongLevels } from './lib/levels-agree.mjs';

export const knownDefects = {};
export const timeouts = { byTouch: 1_500_000 };

export async function byTouch(ctx) {
  await inEveryLanguage('touch', (language) => wrongLevels(ctx, language, 'touch'));
}
