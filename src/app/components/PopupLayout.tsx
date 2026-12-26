/**
 * The one layout of a word's popup and a phrase's sheet (launch plan B10), so
 * that going through a phrase feels the same as going through a word:
 *
 * - `head`: the word or the phrase, with the "⋯" menu;
 * - `corner`: the sheet's handle and the close button, which definition-popup.css places
 *   in the corner; in the accessibility tree they follow the header (or, with
 *   `cornerAfterBody`, the scrolling part, when that starts with the phrase);
 * - `lead`: what does not scroll away under the header (a phrase's translation);
 * - the body (`bodyRef`, `children`): the part that scrolls;
 * - `controls`: the part under it that stays (the state line, the levels,
 *   Previous and Next).
 */
import type { ComponentChildren, Ref } from 'preact';

export function PopupLayout({
  head,
  corner,
  cornerAfterBody = false,
  lead,
  bodyRef,
  children,
  controls,
}: {
  head: ComponentChildren;
  corner: ComponentChildren;
  cornerAfterBody?: boolean;
  lead?: ComponentChildren;
  bodyRef: Ref<HTMLDivElement>;
  children: ComponentChildren;
  controls: ComponentChildren;
}) {
  return (
    <>
      {head}
      {!cornerAfterBody && corner}
      {lead && <div class="hl-popup-lead">{lead}</div>}
      <div ref={bodyRef} class="hl-popup-body">
        {children}
      </div>
      {controls}
      {cornerAfterBody && corner}
    </>
  );
}
