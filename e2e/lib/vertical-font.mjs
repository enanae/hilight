/**
 * Some Linux machines (the cloud test machines) fall back for kanji to a font with no vertical metrics: in vertical
 * text every kanji then has no height and they all overlap, so no finger can find one. A phone or a Mac has a proper
 * Chinese or Japanese font. When the words have no height, the book takes installed fonts that have them.
 */
export async function usableVerticalFont(page) {
  const flat = () => window.__e2e.words().some((s) => window.__e2e.inView(s, true) && s.getBoundingClientRect().height < 2);
  if (!(await page.evaluate(flat))) return;
  await page.evaluate(() => {
    // Unifont after the Japanese fonts: it has the traditional Chinese characters (說) that IPAGothic lacks.
    window.__e2e.content().style.fontFamily = "'IPAGothic', 'IPAexGothic', 'Noto Sans CJK JP', 'Unifont', sans-serif";
  });
  await page.waitFor(() => !window.__e2e.words().some((s) => window.__e2e.inView(s, true) && s.getBoundingClientRect().height < 2), {
    message: 'kanji with a height in vertical text (no Chinese or Japanese font with vertical metrics on this machine)',
  });
}
