/** Turns the pages of the app (app-pages.mjs) and the measured places of their buttons into designs the simulation can run. */

/** A picture's file is called by its number in the screen catalog and its name: "78-panel-low.png". */
export const pictureNamed = (places, picture) => places.find((p) => p.file.replace(/^\d+-|\.png$/g, '') === picture);

/** The button of that name in that picture: the one called exactly so, or else the first whose name starts so. */
function buttonIn(places, picture, name, exact) {
  const page = pictureNamed(places, picture);
  if (!page) throw new Error(`no picture called "${picture}"`);
  const found = page.controls.find((c) => c.name === name) ?? (exact ? undefined : page.controls.find((c) => c.name.startsWith(name)));
  if (!found) throw new Error(`"${name}" is not in "${picture}": ${page.controls.map((c) => c.name).join(', ')}`);
  return found;
}

/** What a press is called in the results, and where it is. Scrolling is the simulation's own touch. */
function touchOf(places, page, press) {
  if (press === 'scroll') return { move: 'scroll' };
  const asked = typeof press === 'string' ? { button: press } : press;
  if ('at' in asked) return { picture: page.picture, move: press.name, x: press.at[0], y: press.at[1], w: press.w, h: press.h, holdMs: press.holdMs, ...(press.to && { to: { x: press.to[0], y: press.to[1] } }) };
  const { button, picture = page.picture, exact = false } = asked;
  const { hit } = buttonIn(places, picture, button, exact);
  return { picture, move: button, x: hit.x + hit.w / 2, y: hit.y + hit.h / 2, w: hit.w, h: hit.h };
}

/** The design of a page's task, and the session that does it once in each of its ways. */
export function taskOf(page, places) {
  const ways = (page.ways ?? [page.presses]).map((presses) => presses.map((press) => touchOf(places, page, press)));
  const touches = [...new Map(ways.flat().map((t) => [t.move, t])).values()].filter((t) => 'x' in t);
  const { viewport } = pictureNamed(places, page.picture);
  return {
    design: { id: page.id, name: page.name, page: viewport, touches, steps: { task: ways.map((way) => way.map((t) => t.move)) } },
    session: { words: ways.length, often: { task: ways.length } },
  };
}
