/**
 * What a drawing shows that the app does not have. This function runs in the page (page.evaluate), so it stands alone.
 * It gives one entry for each kind of fault and size: { kind, size, count, where }.
 */
export function offTheAppsSizes({ sizes, iconLines, inside, skip, largerLetters }) {
  const HAIRLINE = 1;
  const EXAMPLES = 3;
  const NEARLY = 0.51;
  const SAME_LINE = 6;
  const BUTTON = 'button, [role=button]';
  const found = new Map();
  // The same line can be written 14.5 or 14.500.
  const asNumbers = (line) => line.replace(/\d*\.\d+/g, Number);
  const known = new Set(iconLines.map(asNumbers));

  const isOneOf = (list, px) => list.some((size) => Math.abs(size - px) < 0.05);
  const nameOf = (e) => e.tagName.toLowerCase() + [...e.classList].slice(0, 2).map((name) => `.${name}`).join('');
  function report(kind, size, element) {
    const key = `${kind} ${size}`;
    const entry = found.get(key) ?? { kind, size, count: 0, where: [] };
    entry.count += 1;
    const name = nameOf(element);
    if (entry.where.length < EXAMPLES && !entry.where.includes(name)) entry.where.push(name);
    found.set(key, entry);
  }

  function* elementsIn(parent) {
    for (const child of parent.children) {
      if (child.matches('style,script') || (skip && child.matches(skip))) continue;
      yield child;
      if (child.matches('svg')) continue;
      if (child.shadowRoot) yield* elementsIn(child.shadowRoot);
      yield* elementsIn(child);
    }
  }
  function* startsIn(parent) {
    if (!inside) return yield parent;
    for (const element of elementsIn(parent)) if (element.matches(inside)) yield element;
  }

  const hasText = (e) => [...e.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
  const lettersOf = (e) => parseFloat(getComputedStyle(e).fontSize);
  const weightOf = (style) => Number(style.fontWeight) || (style.fontWeight === 'bold' ? 700 : 400);
  function linesOfText(e) {
    const range = document.createRange();
    range.selectNodeContents(e);
    return new Set([...range.getClientRects()].filter((r) => r.height > 4).map((r) => Math.round(r.bottom / 6))).size;
  }

  function checkSpaces(e, style) {
    const laidOut = /flex|grid/.test(style.display) && e.children.length > 1;
    const between = [...(laidOut ? ['rowGap', 'columnGap'] : []), 'marginTop', 'marginBottom', 'marginLeft', 'marginRight'];
    for (const side of between) {
      // What the browser works out (margin: auto) is no size that was chosen; it is seldom a whole number or small.
      const px = Math.abs(parseFloat(style[side]));
      const chosen = px > HAIRLINE && px <= Math.max(...sizes.between);
      if (chosen && !isOneOf(sizes.between, px)) report('space between things', px, e);
    }
    for (const side of ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight']) {
      const px = parseFloat(style[side]);
      if (px > HAIRLINE && px <= Math.max(...sizes.inside) && !isOneOf(sizes.inside, px)) report('space inside a thing', px, e);
    }
  }

  function checkCorners(e, style, box) {
    if (style.borderTopLeftRadius.includes('%')) return;
    const px = parseFloat(style.borderTopLeftRadius);
    const round = px * 2 >= Math.min(box.width, box.height) - NEARLY;
    if (px && !round && !isOneOf(sizes.corners, px)) report('corner', px, e);
  }

  function checkLetters(e, style) {
    if (!isOneOf(sizes.letters, parseFloat(style.fontSize))) report('letters', parseFloat(style.fontSize), e);
    if (!sizes.weights.includes(weightOf(style))) report('weight of letters', weightOf(style), e);
  }

  /** The words on a button; a caption under them is smaller. */
  const largestLettersIn = (button) => Math.max(0, ...[button, ...button.querySelectorAll('*')].filter(hasText).map(lettersOf));
  function rowOf(button) {
    let row = button.parentElement;
    while (row && row.querySelectorAll(BUTTON).length < 2) row = row.parentElement;
    return row;
  }

  /** Buttons that stand side by side have letters of one size. */
  function checkSideBySide(buttons) {
    const rows = new Map();
    for (const button of buttons) {
      const [box, row, px] = [button.getBoundingClientRect(), rowOf(button), largestLettersIn(button)];
      if (!row || !px) continue;
      const lines = rows.get(row) ?? rows.set(row, new Map()).get(row);
      const middle = Math.round((box.top + box.height / 2) / SAME_LINE);
      lines.set(middle, (lines.get(middle) ?? new Set()).add(px));
    }
    for (const [row, lines] of rows) {
      for (const letters of lines.values()) {
        if (letters.size > 1) report('letters on buttons side by side', [...letters].sort((a, b) => a - b).join(' and '), row);
      }
    }
  }

  /** A button is one of the app's heights, or higher where its text takes more than one line or larger letters. */
  function checkButton(e, box) {
    const px = Math.round(box.height * 10) / 10;
    const grewWithItsText = px > Math.min(...sizes.buttons) && (largerLetters || linesOfText(e) > 1);
    if (!grewWithItsText && !sizes.buttons.some((size) => Math.abs(size - px) < NEARLY)) report('height of a button', px, e);
  }

  function checkIcon(e) {
    const lines = [...e.querySelectorAll('path')].map((path) => path.getAttribute('d'));
    if (lines.length && !lines.some((line) => known.has(asNumbers(line)))) report('icon the app does not have', lines[0].slice(0, 24), e);
  }

  const buttons = new Set();
  for (const start of startsIn(document.body)) {
    for (const e of elementsIn(start)) {
      const box = e.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      if (e.matches('svg')) {
        checkIcon(e);
        continue;
      }
      const style = getComputedStyle(e);
      if (hasText(e)) checkLetters(e, style);
      if (e.matches(BUTTON)) {
        buttons.add(e);
        checkButton(e, box);
      }
      checkCorners(e, style, box);
      checkSpaces(e, style);
    }
  }
  checkSideBySide(buttons);
  return [...found.values()].sort((a, b) => a.kind.localeCompare(b.kind) || (a.size > b.size ? 1 : -1));
}
