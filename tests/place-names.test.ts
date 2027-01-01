/** The places have the same names everywhere (src/app/place-names.ts): Help writes them out in a sentence of its own. */
import { describe, expect, it } from 'vitest';
import { MENU_GROUPS } from '../src/app/components/Footline';
import helpSource from '../src/app/components/HelpModal.tsx?raw';
import { PLACE_NAMES } from '../src/app/place-names';

describe('the names of the places', () => {
  const inTheMenu = MENU_GROUPS.flatMap((group) => group.places).map((place) => place.name);

  it('are the names in the menu', () => {
    expect([...inTheMenu].sort()).toEqual(Object.values(PLACE_NAMES).sort());
  });

  it('are listed in Help as the menu lists them', () => {
    const listed = inTheMenu.filter((name) => name !== PLACE_NAMES.home);
    expect(helpSource).toContain(`to open the menu: ${listed.slice(0, -1).join(', ')} and ${listed.at(-1)}.`);
  });
});
