/**
 * The rules that give each level its mark (see levels/marks.ts), shared by every section view. Their own module, so
 * that the app can keep them in step with the settings before the reader's code has arrived (word-levels.ts).
 */
import { DEFAULT_LEVELS } from '../levels/config';
import { levelsCss } from '../levels/marks';

let levelCss = levelsCss(DEFAULT_LEVELS);
/** The level stylesheets of the views made so far; one whose view was dropped goes with its shadow root. */
const levelStyles = new Set<WeakRef<HTMLStyleElement>>();

/** Give every section view, made or to be made, these level rules. */
export function setLevelStyles(css: string): void {
  levelCss = css;
  for (const ref of levelStyles) {
    const style = ref.deref();
    if (style) style.textContent = css;
    else levelStyles.delete(ref);
  }
}

/** A stylesheet with the level rules for a new view, kept in step with them from now on. */
export function levelStyleFor(doc: Document): HTMLStyleElement {
  const style = doc.createElement('style');
  style.textContent = levelCss;
  levelStyles.add(new WeakRef(style));
  return style;
}
