/** Store a language's dictionary on the device as its download does, the parts first and the index last. */
export const storeDictionary = (page, lang) =>
  page.evaluate(async (language) => {
    const folder = new URL(`dictionaries/${language}/`, location.href).href;
    const cache = await caches.open('hilight-dictionaries');
    const { parts } = await (await fetch(`${folder}index.json`)).json();
    await cache.addAll(parts.map(({ file }) => folder + file));
    await cache.add(`${folder}index.json`);
  }, lang);
