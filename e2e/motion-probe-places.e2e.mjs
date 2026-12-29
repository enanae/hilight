import { LAPTOP, openStory, PHONE, record, say, sleep, step } from './lib/motion-record.mjs';
export const onlyWhenNamed = true;
export const knownDefects = {};
const PLACES = [['Vocabulary', '#vocab-panel'], ['Settings', '.settings-book'], ['Contents', '#toc-panel'], ['Text', '#text-sheet'], ['Practice', '.practice-content'], ['Sort words', '.sort-column, .sort-content, dialog.modal']];
async function walk(ctx, size, side) {
  const page = await openStory(ctx, size);
  await step('menu', async () => say('menu opens', await record(page, { menu: ['#desk', 'top'], seen: ['#desk', 'opacity'] }, () => page.openDesk(), 400)));
  await page.key('Escape');
  await sleep(300);
  for (const [name, sel] of PLACES) await step(name, async () => {
    const box = { place: [sel, side], page: ['.book-host', 'left'] };
    say(`${name} opens`, await record(page, box, () => page.openPlace(name), 500));
    say(`${name} closes`, await record(page, { ...box, copy: ['.leaving', side] }, () => page.key('Escape'), 500));
    await page.escapeOut();
    await sleep(300);
  });
  await step('turned round', async () => {
    say('Vocabulary closed 90 ms after it began to open', await record(page, { place: ['#vocab-panel', side], copy: ['.leaving', side], card: ['.card-edge', side] }, async () => { await page.openPlace('Vocabulary'); await page.key('Escape'); }, 600));
  });
}
export async function phonePlaces(ctx) { await walk(ctx, PHONE, 'top'); }
export async function laptopPlaces(ctx) { await walk(ctx, LAPTOP, 'left'); }
