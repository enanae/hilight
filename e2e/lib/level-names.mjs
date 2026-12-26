/**
 * Has the level buttons show their names ('names') or the levels' looks ('samples') from the next start on.
 *
 * HiLight chooses by itself at its first start, once the saved words are counted (src/app/level-names.ts). A choice
 * stored by a test before that was replaced with HiLight's own, so the test's choice waits for it.
 */
export async function storeLevelNames(page, value) {
  await page.waitFor(() => localStorage.getItem('hilight-level-names') !== null, { message: "HiLight's own choice of level names" });
  await page.evaluate((chosen) => localStorage.setItem('hilight-level-names', chosen), value);
}
