import { describe, expect, it } from 'vitest';
import { labelPoint, labelWidth, placeRing, ringAnchor, ringOuter, RING_INNER_PX, RING_MARGIN_PX, RING_OUTER_PX, RING_WORD_GAP_PX, sectorAt, sectorPath } from '../src/levels/ring';

/** A point `distance` px from the centre at `degrees` clockwise from straight up (y grows downwards). */
const toward = (degrees: number, distance = 70): [number, number] => {
  const r = (degrees * Math.PI) / 180;
  return [distance * Math.sin(r), -distance * Math.cos(r)];
};

describe('sectorAt', () => {
  it('with 3 levels: unknown at the top, then clockwise', () => {
    expect(sectorAt(...toward(0), 3)).toBe(0);
    expect(sectorAt(...toward(120), 3)).toBe(1);
    expect(sectorAt(...toward(240), 3)).toBe(2);
    // The boundary between the first and second sector is at 60 degrees.
    expect(sectorAt(...toward(59.5), 3)).toBe(0);
    expect(sectorAt(...toward(60.5), 3)).toBe(1);
    expect(sectorAt(...toward(-59.5), 3)).toBe(0);
    expect(sectorAt(...toward(-60.5), 3)).toBe(2);
  });

  it('with 4 levels: top, right, bottom, left', () => {
    expect([0, 90, 180, 270].map((d) => sectorAt(...toward(d), 4))).toEqual([0, 1, 2, 3]);
    expect(sectorAt(...toward(44.9), 4)).toBe(0);
    expect(sectorAt(...toward(45.1), 4)).toBe(1);
  });

  it('with 5 levels', () => {
    expect([0, 72, 144, 216, 288].map((d) => sectorAt(...toward(d), 5))).toEqual([0, 1, 2, 3, 4]);
    expect(sectorAt(...toward(35.9), 5)).toBe(0);
    expect(sectorAt(...toward(36.1), 5)).toBe(1);
  });

  it('with 6 levels, each one reachable halfway across the band', () => {
    expect([0, 60, 120, 180, 240, 300].map((d) => sectorAt(...toward(d), 6))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(sectorAt(...toward(29.9), 6)).toBe(0);
    expect(sectorAt(...toward(30.1), 6)).toBe(1);
    expect(sectorAt(...toward(330.1), 6)).toBe(0);
  });

  it('chooses nothing in the hole (about 24 px from the centre) or beyond the outer edge', () => {
    expect(sectorAt(0, 0, 6)).toBeNull();
    expect(sectorAt(...toward(60, RING_INNER_PX - 0.5), 6)).toBeNull();
    expect(sectorAt(...toward(60, RING_INNER_PX + 0.5), 6)).toBe(1);
    expect(sectorAt(...toward(60, RING_OUTER_PX - 0.5), 6)).toBe(1);
    expect(sectorAt(...toward(60, RING_OUTER_PX + 0.5), 6)).toBeNull();
  });

  it('gives every sector of six a target of at least 44 px across and deep', () => {
    const middle = (RING_INNER_PX + RING_OUTER_PX) / 2;
    expect((2 * Math.PI * middle) / 6).toBeGreaterThanOrEqual(44);
    expect(RING_OUTER_PX - RING_INNER_PX).toBeGreaterThanOrEqual(44);
  });
});

describe('placeRing', () => {
  const area = { left: 0, top: 56, right: 375, bottom: 776 };
  const reach = RING_OUTER_PX + RING_MARGIN_PX;

  it('centres the ring on the finger where it fits', () => {
    expect(placeRing(180, 400, area)).toEqual({ x: 180, y: 400, shifted: false });
  });

  it('moves it whole inside the area near the right, left, bottom and top edges', () => {
    expect(placeRing(360, 400, area)).toEqual({ x: 375 - reach, y: 400, shifted: true });
    expect(placeRing(10, 400, area)).toEqual({ x: reach, y: 400, shifted: true });
    expect(placeRing(180, 770, area)).toEqual({ x: 180, y: 776 - reach, shifted: true });
    expect(placeRing(360, 70, area)).toEqual({ x: 375 - reach, y: 56 + reach, shifted: true });
  });

  it('keeps every sector of 3 to 6 reachable at the corner: each one lies inside the area', () => {
    const centre = placeRing(370, 770, area);
    for (const count of [3, 4, 5, 6]) {
      for (let i = 0; i < count; i++) {
        const at = labelPoint(i, count);
        const x = centre.x + at.x;
        const y = centre.y + at.y;
        expect(x > area.left && x < area.right && y > area.top && y < area.bottom).toBe(true);
        expect(sectorAt(x - centre.x, y - centre.y, count)).toBe(i);
      }
    }
    expect(centre.x + RING_OUTER_PX).toBeLessThanOrEqual(area.right);
    expect(centre.y + RING_OUTER_PX).toBeLessThanOrEqual(area.bottom);
  });

  it('centres it in an area too small for it', () => {
    expect(placeRing(10, 10, { left: 0, top: 0, right: 200, bottom: 600 }).x).toBe(100);
  });
});

describe('sectorPath', () => {
  it('draws one closed annular sector per level', () => {
    for (const count of [3, 4, 5, 6]) {
      for (let i = 0; i < count; i++) {
        const d = sectorPath(i, count);
        expect(d.startsWith('M ')).toBe(true);
        expect(d.match(/A /g)).toHaveLength(2);
        expect(d.endsWith('Z')).toBe(true);
      }
    }
  });
});

describe("the hold menu's half ring", () => {
  const half = { shape: 'half' as const };

  it('with 3 levels: unknown on the left, then learning straight up, known on the right', () => {
    expect(sectorAt(...toward(-50), 3, half)).toBe(0);
    expect(sectorAt(...toward(0), 3, half)).toBe(1);
    expect(sectorAt(...toward(50), 3, half)).toBe(2);
  });

  it('chooses nothing beside or below the finger, where it slides to select', () => {
    expect(sectorAt(...toward(-90), 3, half)).toBeNull();
    expect(sectorAt(...toward(90), 3, half)).toBeNull();
    expect(sectorAt(...toward(180), 3, half)).toBeNull();
  });

  it('keeps room above the finger only: near the bottom it stays on the finger', () => {
    const area = { left: 0, top: 56, right: 375, bottom: 776 };
    expect(placeRing(180, 760, area, half)).toEqual({ x: 180, y: 760, shifted: false });
    expect(placeRing(180, 70, area, half).y).toBe(56 + RING_OUTER_PX + RING_MARGIN_PX);
  });

  it('puts each label inside its own sector', () => {
    for (let count = 2; count <= 6; count++) {
      for (let i = 0; i < count; i++) {
        const at = labelPoint(i, count, half);
        expect(sectorAt(at.x, at.y, count, half)).toBe(i);
      }
    }
  });
});

describe("the half ring turned to the right, for vertical text", () => {
  const side = { shape: 'side' as const };

  it('runs from above the finger round to below it, on its right', () => {
    expect(sectorAt(...toward(40), 3, side)).toBe(0);
    expect(sectorAt(...toward(90), 3, side)).toBe(1);
    expect(sectorAt(...toward(140), 3, side)).toBe(2);
    expect(sectorAt(...toward(-90), 3, side)).toBeNull();
  });

  it('keeps room on the right of the finger only', () => {
    const area = { left: 0, top: 56, right: 375, bottom: 776 };
    expect(placeRing(10, 400, area, side)).toEqual({ x: 10, y: 400, shifted: false });
    expect(placeRing(360, 400, area, side).x).toBe(375 - RING_OUTER_PX - RING_MARGIN_PX);
  });
});

describe('where a half stands', () => {
  const word = { left: 100, top: 300, right: 160, bottom: 324 };

  it("stands on the middle of the held word's top edge, wherever on the word the finger came down", () => {
    expect(ringAnchor({ x: 110, y: 312 }, word, 'half')).toEqual({ x: 130, y: 300 - RING_WORD_GAP_PX });
  });

  it("stands on the word's right edge in vertical text, and a whole ring on the finger", () => {
    expect(ringAnchor({ x: 110, y: 312 }, word, 'side')).toEqual({ x: 160 + RING_WORD_GAP_PX, y: 312 });
    expect(ringAnchor({ x: 110, y: 312 }, word, 'full')).toEqual({ x: 110, y: 312 });
  });

  it('chooses nothing where the finger came down on the word, below the flat side', () => {
    const centre = ringAnchor({ x: 110, y: 312 }, word, 'half');
    expect(sectorAt(110 - centre.x, 312 - centre.y, 3, { shape: 'half' })).toBeNull();
  });

  it('grows with the levels, so that each name has room', () => {
    expect([2, 3, 4, 5, 6].map((count) => ringOuter(count, 'half'))).toEqual([RING_OUTER_PX, RING_OUTER_PX, 128, 148, 148]);
    expect(ringOuter(6, 'full')).toBe(RING_OUTER_PX);
    for (let count = 2; count <= 6; count++) expect(labelWidth(count, 'half', { outer: ringOuter(count, 'half') })).toBeGreaterThanOrEqual(56);
  });

  it('fits a 375 px phone with six levels', () => {
    expect(2 * (ringOuter(6, 'half') + RING_MARGIN_PX)).toBeLessThanOrEqual(375);
  });
});
