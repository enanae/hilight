/**
 * The house (Ane's pick, 27 Dec 2026: "drawn like the logo"): the picture of Home and the reader's books, in one hand
 * with the "Hi" logo. The roof is one thick stroke, as heavy as the logo's letters, and the floor is the logo's
 * highlighter stroke. In the head of the reading screen the reader's own books stand in it, in the colours of their
 * covers, and it widens from the fourth book on (BooksHouse). In the Home button and the menu "Hi" itself stands
 * there (HomeMark). Its colours are in house-mark.css.
 */
import type { JSX } from 'preact';

/** A corner of a shape: x, y and how far it is rounded. */
type Corner = readonly [x: number, y: number, round: number];

const near = (n: number): number => Math.round(n * 100) / 100;

/** The point `round` along the way from a corner to the next one, at most half of it. */
function towards([x, y, round]: Corner, [toX, toY]: Corner): string {
  const length = Math.hypot(toX - x, toY - y);
  const part = Math.min(round, length / 2) / length;
  return `${near(x + (toX - x) * part)} ${near(y + (toY - y) * part)}`;
}

/** The outline of a shape with softened corners, like the ends of the logo's marker stroke. */
function softPath(corners: readonly Corner[]): string {
  const sides = corners.map((corner, i) => {
    const before = corners.at(i - 1)!;
    const after = corners[(i + 1) % corners.length]!;
    return `${i === 0 ? 'M' : 'L'}${towards(corner, before)}Q${near(corner[0])} ${near(corner[1])} ${towards(corner, after)}`;
  });
  return `${sides.join('')}Z`;
}

/** The roof: one marker stroke, bent once, with upright ends. */
interface Roof {
  middle: number;
  half: number;
  top: number;
  rise: number;
  thick: number;
  round: number;
}

function roofPath({ middle, half, top, rise, thick, round }: Roof): string {
  const eaves = top + rise;
  return softPath([
    [middle, top, round * 1.8],
    [middle + half, eaves, round],
    [middle + half, eaves + thick, round],
    [middle, top + thick, round * 0.6],
    [middle - half, eaves + thick, round],
    [middle - half, eaves, round],
  ]);
}

const HOUSE_HEIGHT = 28;
/** Where the books stand, a little above the stroke's lower edge, as the letters of the logo do. */
const FLOOR = 26;
const STROKE = { top: 20, bottom: 27.6, round: 1.1 };
/** The house is as wide as this for one, two and three books, and wider for more. */
const NARROWEST = 24.6;
const BESIDE_THE_BOOKS = 5;
const BETWEEN_BOOKS = 0.8;
/** How wide each book is drawn, by how many there are: the shelf keeps six at most (SHELF_MAX). */
const BOOK_WIDTHS = [13, 7.8, 6, 5.6, 5.2, 4.9] as const;
/** Which book is a little shorter than the roof allows, as on a real shelf, by how many there are. */
const SHORTER_BOOK = [null, null, null, 2, 3, 3] as const;

interface DrawnBook {
  hue: number;
  left: number;
  right: number;
  top: number;
}

/** Where each book stands under the roof: up to it, but one or two books leave some air there. */
function placeBooks(hues: readonly number[], roof: Roof): DrawnBook[] {
  const count = hues.length;
  const width = BOOK_WIDTHS[count - 1] ?? BOOK_WIDTHS.at(-1)!;
  const row = count * (width + BETWEEN_BOOKS) - BETWEEN_BOOKS;
  const underTheRoof = (x: number) => roof.top + roof.thick + (Math.abs(x - roof.middle) / roof.half) * roof.rise + 1;
  return hues.map((hue, i) => {
    const left = roof.middle - row / 2 + i * (width + BETWEEN_BOOKS);
    const right = left + width;
    if (count === 1) return { hue, left, right, top: 9.6 };
    if (count === 2) return { hue, left, right, top: i === 0 ? 10.6 : 12.4 };
    return { hue, left, right, top: Math.max(underTheRoof(left), underTheRoof(right)) + (i === SHORTER_BOOK[count - 1] ? 1.8 : 0) };
  });
}

function HouseBook({ book: { hue, left, right, top }, alone }: { book: DrawnBook; alone: boolean }): JSX.Element {
  const spine = left + (alone ? 2.3 : 1.7);
  const line = (y: number, length: number) =>
    softPath([[left + 4.4, y, 0.3], [left + 4.4 + length, y, 0.3], [left + 4.4 + length, y + 1.5, 0.3], [left + 4.4, y + 1.5, 0.3]]);
  return (
    <g style={{ '--cover-hue': hue }}>
      <path class="house-cover" d={softPath([[left, top, 0.5], [right, top, 1.1], [right, FLOOR, 1.1], [left, FLOOR, 0.5]])} />
      <path class="house-spine" d={softPath([[left, top, 0.5], [spine, top, 0], [spine, FLOOR, 0], [left, FLOOR, 0.5]])} />
      {/* One book shows its front, with a title: without it, it looked like a door. */}
      {alone && <path class="house-spine" d={line(top + 3, 6.4) + line(top + 5.8, 4)} />}
    </g>
  );
}

/** The house with the reader's books in it: `hues` are their covers' colours (coverHue), in the shelf's order. */
export function BooksHouse({ hues }: { hues: readonly number[] }): JSX.Element {
  const width = BOOK_WIDTHS[hues.length - 1] ?? BOOK_WIDTHS.at(-1)!;
  const across = Math.max(NARROWEST, hues.length * (width + BETWEEN_BOOKS) - BETWEEN_BOOKS + BESIDE_THE_BOOKS);
  const half = across / 2 - 0.2;
  const roof: Roof = { middle: across / 2, half, top: 0.4, rise: Math.min(11, half * 0.74), thick: 3.5, round: 0.9 };
  const { top, bottom, round } = STROKE;
  return (
    <svg class="house-mark" viewBox={`-0.6 0 ${near(across + 1.2)} ${HOUSE_HEIGHT}`} aria-hidden="true">
      <path class="house-floor" d={softPath([[0.2, top, round], [across - 0.2, top, round], [across - 0.2, bottom, round], [0.2, bottom, round]])} />
      {placeBooks(hues, roof).map((book, i) => (
        <HouseBook key={i} book={book} alone={hues.length === 1} />
      ))}
      <path class="house-roof" d={roofPath(roof)} />
    </svg>
  );
}

/** The letters of the logo, as in public/icon.svg, whose highlighter stroke is 378 wide and starts at 67, 254.7. */
const HI_LETTERS =
  'M322.4453125 352.0H221.3271484375V341.716796875Q224.623046875 341.453125 230.951171875 340.92578125Q237.279296875 340.3984375 239.65234375 339.34375Q244.5302734375 337.3662109375 246.3759765625 334.13623046875Q248.2216796875 330.90625 248.2216796875 325.896484375V261.4287109375H168.3291015625V324.4462890625Q168.3291015625 328.9287109375 170.24072265625 332.48828125Q172.15234375 336.0478515625 176.7666015625 338.025390625Q179.271484375 339.080078125 185.3359375 340.2666015625Q191.400390625 341.453125 195.2236328125 341.716796875V352.0H94.10546875V341.716796875Q97.4013671875 341.5849609375 103.79541015625 340.85986328125Q110.189453125 340.134765625 113.08984375 339.080078125Q117.8359375 337.3662109375 119.681640625 333.87255859375Q121.52734375 330.37890625 121.52734375 325.6328125V193.26953125Q121.52734375 188.6552734375 119.87939453125 185.4912109375Q118.2314453125 182.3271484375 113.08984375 179.9541015625Q109.2666015625 178.240234375 103.0703125 176.85595703125Q96.8740234375 175.4716796875 94.10546875 175.2080078125V164.9248046875H195.2236328125V175.2080078125Q191.13671875 175.4716796875 185.4677734375 176.5263671875Q179.798828125 177.5810546875 176.7666015625 178.50390625Q171.625 180.2177734375 169.97705078125 183.97509765625Q168.3291015625 187.732421875 168.3291015625 191.951171875V247.849609375H248.2216796875V193.26953125Q248.2216796875 188.6552734375 246.5078125 185.4912109375Q244.7939453125 182.3271484375 239.65234375 179.9541015625Q236.224609375 178.3720703125 230.48974609375 176.98779296875Q224.7548828125 175.603515625 221.3271484375 175.2080078125V164.9248046875H322.4453125V175.2080078125Q318.2265625 175.4716796875 312.953125 176.32861328125Q307.6796875 177.185546875 303.4609375 178.50390625Q298.451171875 180.2177734375 296.7373046875 183.9091796875Q295.0234375 187.6005859375 295.0234375 191.951171875V324.4462890625Q295.0234375 329.1923828125 296.7373046875 332.48828125Q298.451171875 335.7841796875 303.4609375 338.025390625Q306.625 339.34375 312.62353515625 340.3984375Q318.6220703125 341.453125 322.4453125 341.716796875Z M422.5087890625 352.0H339.1884765625V342.3759765625Q342.6162109375 342.1123046875 345.912109375 341.716796875Q349.2080078125 341.3212890625 351.5810546875 340.3984375Q355.7998046875 338.81640625 357.513671875 335.85009765625Q359.2275390625 332.8837890625 359.2275390625 328.005859375V251.27734375Q359.2275390625 246.6630859375 357.1181640625 243.16943359375Q355.0087890625 239.67578125 351.8447265625 237.56640625Q349.4716796875 235.984375 344.65966796875 234.5341796875Q339.84765625 233.083984375 335.892578125 232.6884765625V223.064453125L400.4921875 219.63671875L402.4697265625 221.6142578125V326.2919921875Q402.4697265625 330.90625 404.447265625 334.13623046875Q406.4248046875 337.3662109375 410.1162109375 338.9482421875Q412.7529296875 340.134765625 415.9169921875 341.0576171875Q419.0810546875 341.98046875 422.5087890625 342.3759765625ZM403.2607421875 172.17578125Q403.2607421875 182.1953125 395.54833984375 189.24853515625Q387.8359375 196.3017578125 377.2890625 196.3017578125Q366.6103515625 196.3017578125 358.89794921875 189.24853515625Q351.185546875 182.1953125 351.185546875 172.17578125Q351.185546875 162.15625 358.89794921875 155.037109375Q366.6103515625 147.91796875 377.2890625 147.91796875Q387.9677734375 147.91796875 395.6142578125 155.037109375Q403.2607421875 162.15625 403.2607421875 172.17578125Z';

/** The house with the "Hi" logo standing in it: Home, in the row of books and in the menu. */
export function HomeMark({ class: className }: { class?: string }): JSX.Element {
  return (
    <svg class={className ? `home-mark ${className}` : 'home-mark'} viewBox="10 24.5 72 72" aria-hidden="true">
      <g transform="translate(15 58) scale(0.164) translate(-67 -150)">
        <rect class="house-floor" x="67" y="254.7" width="378" height="107.3" rx="18" />
        <path class="house-letters" d={HI_LETTERS} />
      </g>
      <path class="house-roof" d={roofPath({ middle: 46, half: 35, top: 25.5, rise: 25.5, thick: 8.4, round: 2.2 })} />
    </svg>
  );
}
