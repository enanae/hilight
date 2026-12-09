/**
 * Some Linux machines (the cloud test machines) fall back for kanji to a font with no vertical metrics: in vertical
 * text every kanji then has no height and they all overlap, so no finger can find one. A phone or a Mac has a proper
 * Japanese font. When the words have no height, the book takes an installed Japanese font that has them.
 */
export async function usableVerticalFont(page) {
  const flat = () => window.__e2e.words().some((s) => window.__e2e.inView(s, true) && s.getBoundingClientRect().height < 2);
  if (!(await page.evaluate(flat))) return;
  await page.evaluate(() => {
    window.__e2e.content().style.fontFamily = "'IPAGothic', 'IPAexGothic', 'Noto Sans CJK JP', sans-serif";
  });
  await page.waitFor(() => !window.__e2e.words().some((s) => window.__e2e.inView(s, true) && s.getBoundingClientRect().height < 2), {
    message: 'kanji with a height in vertical text (no Japanese font with vertical metrics on this machine)',
  });
}
