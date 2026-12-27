/**
 * The phones and hands the simulation knows.
 *
 * Phone sizes are the makers' own. `browserBelow` is how much of the screen the browser's own bar takes below the page,
 * in CSS px; opened from the Home Screen, the page reaches the bottom of the screen.
 */
export const PHONES = {
  small: { name: 'iPhone 13 mini', bodyMm: { width: 64.2, height: 131.5 }, screenPx: { width: 375, height: 812 }, pxPerMm: 6.51, browserBelow: 134 },
  usual: { name: 'iPhone 15', bodyMm: { width: 71.6, height: 147.6 }, screenPx: { width: 393, height: 852 }, pxPerMm: 6.04, browserBelow: 134 },
  large: { name: 'iPhone 15 Pro Max', bodyMm: { width: 76.7, height: 159.9 }, screenPx: { width: 430, height: 932 }, pxPerMm: 6.04, browserBelow: 134 },
};

/** Hand length in mm, from the wrist to the tip of the middle finger: average and one standard deviation to each side (Le et al. 2018: 184 ± 17). */
export const HANDS = { small: 167, usual: 184, large: 201 };

/** Where the page of a design is on the glass of a phone: turns its CSS px into mm from the left and from the bottom of the phone. */
export function pageOnPhone(page, phone, opened = 'home') {
  const screenWidth = phone.screenPx.width / phone.pxPerMm;
  const sideRim = (phone.bodyMm.width - screenWidth) / 2;
  const bottomRim = (phone.bodyMm.height - phone.screenPx.height / phone.pxPerMm) / 2;
  const below = opened === 'browser' ? phone.browserBelow : 0;
  return {
    screenWidth,
    sideRim,
    /** A page is as wide as the phone, and its foot stands at the foot of the screen, so heights are counted from there. */
    toMm: ({ x, y }) => ({ x: sideRim + (x / page.width) * screenWidth, up: bottomRim + (page.height - y + below) / phone.pxPerMm }),
    sizeToMm: ({ w = 44, h = 44 }) => ({ w: (w / page.width) * screenWidth, h: h / phone.pxPerMm }),
  };
}
