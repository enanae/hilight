interface AudioSessionNavigator {
  audioSession?: { type: string };
}

/**
 * What an iPhone does with HiLight's sound: it follows the ring/silent switch, and mixes with music or a podcast playing
 * elsewhere instead of stopping it (the "ambient" audio session). Asked for before the page's first sound.
 */
export function mixWithOtherApps(): void {
  const session = (navigator as AudioSessionNavigator).audioSession;
  if (session) session.type = 'ambient';
}
