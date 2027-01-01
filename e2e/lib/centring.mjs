/**
 * Icons and names that do not stand in the middle of their button (Ane, 29 Dec 2026: "stuff not looking centered when it
 * should be"). Measured from what is drawn, not from the boxes: an icon by its lines, a name by its capital letters, since
 * a box can be centred while the drawing inside it is not.
 *
 * Used by e2e/centring.e2e.mjs (the guard) and by e2e/screens.mjs --centring (every screen).
 */

/**
 * How far from the middle, in pixels, before a reader's eye notices it. Letters have uneven sides, so they get more, and
 * an arrow beside a name weighs so little that the two look centred a few pixels off.
 */
export const CENTRING_TOLERANCE = { icon: 1, name: 1.75, both: 4 };

/** Runs in the page: one entry for each icon or name in a button, with how far it is from the button's middle. */
function measureCentring() {
  const CONTROLS = 'button, a.btn, [role="button"], [role="tab"], [role="radio"], .joined-row > label';
  /* The house at the top of the page stands in the middle by itself; its arrow hangs outside. */
  const HANGING = '.running-head-title';
  const SHAPES = 'path, circle, rect, line, polyline, polygon, ellipse, text';
  const visible = (element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && element.getClientRects().length > 0;
  const popupRoot = window.__e2e?.popup?.()?.getRootNode?.();
  const bookRoot = window.__e2e?.root?.()?.getRootNode?.();
  const roots = [...new Set([document, popupRoot, bookRoot].filter(Boolean))];

  const union = (boxes) => ({
    left: Math.min(...boxes.map((box) => box.left)),
    right: Math.max(...boxes.map((box) => box.right)),
    top: Math.min(...boxes.map((box) => box.top)),
    bottom: Math.max(...boxes.map((box) => box.bottom)),
  });
  const middle = (box) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });

  const shapeInk = (shape) => {
    const box = shape.getBBox();
    const toScreen = shape.getScreenCTM();
    const corners = [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height], [box.x + box.width, box.y + box.height]]
      .map(([x, y]) => new DOMPoint(x, y).matrixTransform(toScreen));
    return union(corners.map(({ x, y }) => ({ left: x, right: x, top: y, bottom: y })));
  };
  const isDrawn = (shape) => {
    const { stroke, fill, display } = getComputedStyle(shape);
    return display !== 'none' && (stroke !== 'none' || fill !== 'none') && !shape.closest('defs, clipPath, mask');
  };
  const iconInk = (svg) => {
    const shapes = [...svg.querySelectorAll(SHAPES)].filter(isDrawn);
    return shapes.length > 0 ? union(shapes.map(shapeInk)) : null;
  };

  const pen = document.createElement('canvas').getContext('2d');
  /** A font's own proportions, measured large: at the size on screen the canvas rounds them to whole pixels. */
  const proportionsOf = ({ fontStyle, fontWeight, fontFamily }) => {
    pen.font = `${fontStyle} ${fontWeight} 1000px ${fontFamily}`;
    const { fontBoundingBoxAscent, fontBoundingBoxDescent, actualBoundingBoxAscent } = pen.measureText('H');
    const lineHeight = fontBoundingBoxAscent + fontBoundingBoxDescent;
    return { baseline: fontBoundingBoxAscent / lineHeight, capital: actualBoundingBoxAscent / lineHeight };
  };
  /** A piece of text on one line, from the top of its capital letters to the line they stand on. */
  const nameInk = (node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const line = union([...range.getClientRects()].filter((rect) => rect.width > 1));
    const height = line.bottom - line.top;
    const { baseline, capital } = proportionsOf(getComputedStyle(node.parentElement));
    const bottom = line.top + height * baseline;
    return { left: line.left, right: line.right, top: bottom - height * capital, bottom };
  };
  const linesOf = (node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return new Set([...range.getClientRects()].filter((rect) => rect.width > 1).map((rect) => Math.round(rect.top))).size;
  };

  const partsOf = (control) => {
    const icons = [...control.querySelectorAll('svg')].filter(visible).map((svg) => ({ kind: 'icon', ink: iconInk(svg) }));
    const names = [];
    const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent.trim() === '' || node.parentElement.closest('svg') || !visible(node.parentElement)) continue;
      names.push({ kind: 'name', ink: linesOf(node) === 1 ? nameInk(node) : null });
    }
    return [...icons, ...names];
  };
  const isCentredAcross = (control) => {
    const style = getComputedStyle(control);
    return style.display.includes('flex') ? (style.flexDirection.startsWith('column') ? style.alignItems : style.justifyContent) === 'center' : style.textAlign === 'center';
  };
  /** Side by side, as an icon before its name; an icon over its name, or two lines, are placed by the eye instead. */
  const standInOneRow = (parts) => Math.max(...parts.map(({ ink }) => ink.top)) < Math.min(...parts.map(({ ink }) => ink.bottom));
  /** Without a fill or a line round it the reader does not see where the button ends, so nothing looks off its middle. */
  const hasFace = (control) => {
    const { backgroundColor, borderTopColor, borderTopWidth } = getComputedStyle(control);
    const NONE = 'rgba(0, 0, 0, 0)';
    return backgroundColor !== NONE || (parseFloat(borderTopWidth) > 0 && borderTopColor !== NONE);
  };
  const round = (value) => Math.round(value * 10) / 10;

  const found = [];
  for (const root of roots) {
    for (const control of root.querySelectorAll(CONTROLS)) {
      if (!visible(control) || !hasFace(control) || control.matches(HANGING)) continue;
      const box = control.getBoundingClientRect();
      const parts = partsOf(control);
      if (parts.length === 0 || parts.some((part) => part.ink === null) || !standInOneRow(parts)) continue;
      const own = middle(box);
      const all = middle(union(parts.map((part) => part.ink)));
      found.push({
        control: (control.getAttribute('aria-label') || control.textContent).replace(/\s+/g, ' ').trim().slice(0, 40),
        className: String(control.className).slice(0, 60),
        kind: new Set(parts.map((part) => part.kind)).size === 1 ? parts[0].kind : 'both',
        across: isCentredAcross(control) ? round(all.x - own.x) : 0,
        down: round(all.y - own.y),
        width: round(box.width),
        height: round(box.height),
        at: [Math.round(box.left), Math.round(box.top)],
      });
    }
  }
  return found;
}

/** How far each button's icon and name are from its middle. */
export const centringOnPage = (page) => page.evaluate(measureCentring);

/** Those a reader would notice. Up and down there is no arrow to one side, so the two together get no more than a name. */
export const offCentre = (measured) =>
  measured.filter(({ kind, across, down }) => Math.abs(across) > CENTRING_TOLERANCE[kind] || Math.abs(down) > Math.min(CENTRING_TOLERANCE[kind], CENTRING_TOLERANCE.name));
