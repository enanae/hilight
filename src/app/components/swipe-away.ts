/**
 * A toast flicked sideways goes (Ane: "there should be a way to dismiss toasts like that"). It follows the finger or
 * pointer across, and past a third of its width, or a quick flick, it is put away; short of that it slides back.
 * A tap on its buttons is left alone: only a move sideways counts.
 */
const START_PX = 10;
const FLICK_PX_PER_MS = 0.6;

export function swipeAway(onGone: () => void) {
  let from: { x: number; y: number; t: number; id: number } | null = null;
  let sideways = false;

  const reset = (el: HTMLElement) => {
    el.style.removeProperty('transform');
    el.style.removeProperty('opacity');
    el.style.removeProperty('transition');
    from = null;
    sideways = false;
  };

  return {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0) return;
      from = { x: event.clientX, y: event.clientY, t: event.timeStamp, id: event.pointerId };
      sideways = false;
    },
    onPointerMove: (event: PointerEvent) => {
      if (!from || event.pointerId !== from.id) return;
      const el = event.currentTarget as HTMLElement;
      const dx = event.clientX - from.x;
      const dy = event.clientY - from.y;
      if (!sideways) {
        if (Math.abs(dx) < START_PX || Math.abs(dx) < Math.abs(dy)) return;
        sideways = true;
        el.setPointerCapture?.(event.pointerId);
        el.style.transition = 'none';
      }
      el.style.transform = `translateX(${dx}px)`;
      el.style.opacity = String(Math.max(0.2, 1 - Math.abs(dx) / el.offsetWidth));
    },
    onPointerUp: (event: PointerEvent) => {
      if (!from || event.pointerId !== from.id) return;
      const el = event.currentTarget as HTMLElement;
      if (!sideways) return void (from = null);
      const dx = event.clientX - from.x;
      const speed = Math.abs(dx) / Math.max(1, event.timeStamp - from.t);
      const gone = Math.abs(dx) > el.offsetWidth / 3 || speed > FLICK_PX_PER_MS;
      reset(el);
      if (gone) onGone();
    },
    onPointerCancel: (event: PointerEvent) => reset(event.currentTarget as HTMLElement),
    // A swipe that started on a button must not also press it.
    onClickCapture: (event: MouseEvent) => {
      if (sideways) event.stopPropagation();
    },
  };
}
