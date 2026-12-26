/** Levels given with the keyboard, on a laptop, are the levels shown and saved, in every language (lib/levels-agree.mjs). */
import { inEveryLanguage, wrongLevels } from './lib/levels-agree.mjs';

export const knownDefects = {};
export const timeouts = { byKeyboard: 1_500_000 };

export async function byKeyboard(ctx) {
  await inEveryLanguage('keyboard', (language) => wrongLevels(ctx, language, 'keyboard'));
}
