/** Levels given with the mouse, on a laptop, are the levels shown and saved, in every language (lib/levels-agree.mjs). */
import { inEveryLanguage, wrongLevels } from './lib/levels-agree.mjs';

export const knownDefects = {};
export const timeouts = { byMouse: 1_500_000 };

export async function byMouse(ctx) {
  await inEveryLanguage('mouse', (language) => wrongLevels(ctx, language, 'mouse'));
}
