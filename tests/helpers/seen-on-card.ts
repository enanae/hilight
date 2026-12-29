/**
 * What a reader sees of a Practice card. The answer is laid out from the start in the room it will have, out of sight
 * (visibility: hidden in practice-card.css, which these tests do not load), so a test that asks what is seen leaves it out.
 */
export const seen = (selector: string): Element | null => [...document.querySelectorAll(selector)].find((part) => !part.closest('.practice-answer-unseen')) ?? null;

export function seenText(selector = 'body'): string {
  const copy = document.querySelector(selector)?.cloneNode(true) as Element | undefined;
  copy?.querySelectorAll('.practice-answer-unseen').forEach((part) => part.remove());
  return copy?.textContent ?? '';
}
