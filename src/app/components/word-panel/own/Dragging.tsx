/**
 * What the reader sees while something on the word panel is dragged: the thing itself at the finger, a line where it will
 * stand, and "No room" over every line that cannot take it. A thumb covers all of that (Ane, 29 Dec 2026: "this 'no room'
 * would just be covered visually by the user's thumb"), so with a finger a box above the thumb says it too.
 */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { isButton, looksOf, type ButtonLook, type PartId } from '../../../../word-panel/parts';
import type { Box, Finger, Meant, Place } from '../../../../word-panel/places';
import { dragged, type Dragged } from './dragged';
import { nameOf } from './part-faces';
import { PartButton } from './PartButton';
import type { Subject } from './subject';

/** px from the middle of a press up to where a thumb no longer covers anything. */
const ABOVE_THUMB = 54;
const EDGE = 8;
const NO_ROOM = 'No room';
/** px. What is held gets this small where there is no room for it. */
const SMALL = { width: 96, height: 44 };

const over = ({ left, right, top, bottom }: Box): Record<string, string> => ({ left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });

export function Dragging({ subject }: { subject: Subject }): JSX.Element | null {
  const held = dragged.value;
  if (!held) return null;
  const { meant, line, full, finger, byMouse } = held;
  return (
    <div class="own-dragging" aria-hidden="true">
      {full.map((box) => (
        <span key={box.top} class="own-no-room" style={over(box)}>
          {/* At the finger it is said by what is held, or above the thumb. */}
          {!isAt(finger, box) && NO_ROOM}
        </span>
      ))}
      {meant.place && line && <Line {...meant.place} box={line} />}
      <Held held={held} subject={subject} />
      {!byMouse && <AboveThumb finger={finger} says={saidAbove(held.id, meant, subject)} />}
    </div>
  );
}

const isAt = ({ x, y }: Finger, { left, right, top, bottom }: Box): boolean => x >= left && x <= right && y >= top && y <= bottom;

function Line({ kind, box, x }: Pick<Place, 'kind' | 'box' | 'x'>): JSX.Element {
  const upright = kind === 'beside';
  return <span class={`own-place-line${upright ? ' own-place-line-upright' : ''}`} style={upright ? { left: `${x}px`, top: `${box.top}px`, height: `${box.bottom - box.top}px` } : { left: `${box.left}px`, top: `${(box.top + box.bottom) / 2}px`, width: `${box.right - box.left}px` }} />;
}

/** A row is nearly as wide as the screen, and stays on it whole when the finger moves sideways. */
const onScreen = (left: number, width: number): number => Math.max(EDGE, Math.min(window.innerWidth - width - EDGE, left));

const hasNoRoom = ({ strip, place }: Meant): boolean => strip !== null && place === null;

/** It keeps its look where it can, and is drawn as it will look where it has to change. */
function Held({ held: { id, look, picture, width, height, grip, finger, byMouse, meant }, subject }: { held: Dragged; subject: Subject }): JSX.Element {
  const isRefused = hasNoRoom(meant);
  // A name is cut in the small box, so an icon stands there where the thing has one.
  const refusedLook = isRefused && !byMouse && looksOf(id).includes('icon') ? 'icon' : null;
  const becomes = refusedLook ?? (meant.place && meant.place.look !== look && isButton(meant.place.look) ? meant.place.look : null);
  const isSmall = isRefused || becomes === 'icon';
  const size = isSmall ? SMALL : { width, height };
  // Where in the thing the finger is, also when it has got smaller.
  const at = { x: onScreen(finger.x - (grip.x / width) * size.width, size.width), y: finger.y - (grip.y / height) * size.height };
  return (
    <div class={`own-held${isRefused ? ' own-held-refused' : ''}`} style={{ transform: `translate(${at.x}px, ${at.y}px)`, width: `${size.width}px`, height: `${size.height}px` }}>
      <div class="own-held-lifted">{becomes ? <InItsNewLook id={id} look={becomes} subject={subject} /> : isRefused ? <b>{byMouse ? NO_ROOM : nameOf(id, subject)}</b> : <Picture element={picture} />}</div>
    </div>
  );
}

const InItsNewLook = ({ id, look, subject }: { id: PartId; look: ButtonLook; subject: Subject }): JSX.Element => (
  <div class="own-panel own-panel-place">
    <PartButton id={id} look={look} area="panel" subject={subject} />
  </div>
);

function Picture({ element }: { element: HTMLElement }): JSX.Element {
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => frame.current!.replaceChildren(element), [element]);
  return <div ref={frame} class="own-held-picture" />;
}

interface Said {
  before?: string | undefined;
  thing: string;
  after?: string | undefined;
  look: 'beside' | 'row' | 'noRoom';
}

function saidAbove(id: PartId, { strip, place }: Meant, subject: Subject): Said | null {
  const thing = nameOf(id, subject);
  if (strip && !place) return { thing: `${NO_ROOM} for ${thing}`, look: 'noRoom' };
  if (!place || place.isHome) return null;
  const [before, after] = place.mates;
  return { thing, look: place.kind, before: before && nameBeside(before, 'end', subject), after: after && nameBeside(after, 'start', subject) };
}

/** Three levels are one part, and a reader sees the nearest of them. */
const nameBeside = (id: PartId, side: 'start' | 'end', subject: Subject): string => (id === 'levels' ? (side === 'end' ? 'Known' : 'Unknown') : nameOf(id, subject));

function AboveThumb({ finger, says }: { finger: Finger; says: Said | null }): JSX.Element | null {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const said = says && [says.look, says.before, says.thing, says.after].join('|');
  useLayoutEffect(() => {
    if (box.current) setSize({ width: box.current.offsetWidth, height: box.current.offsetHeight });
  }, [said]);
  if (!says) return null;
  const left = Math.max(EDGE, Math.min(window.innerWidth - size.width - EDGE, finger.x - size.width / 2));
  const top = Math.max(EDGE, finger.y - ABOVE_THUMB - size.height);
  return (
    <div ref={box} class={`own-above-thumb own-above-thumb-${says.look}`} style={{ transform: `translate(${left}px, ${top}px)` }}>
      {says.look === 'row' && <i />}
      {says.before && <span>{says.before}</span>}
      <b>{says.thing}</b>
      {says.after && <span>{says.after}</span>}
      {says.look === 'row' && <i />}
    </div>
  );
}
