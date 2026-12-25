// A clock beside the page, for eight-actions.js: says that it has started (0), then the length of every gap between its
// ticks that is longer than STALL_MS, whatever the page itself is busy with.
const STALL_MS = 400;
const TICK_MS = 50;
postMessage(0);
let last = performance.now();
setInterval(() => {
  const now = performance.now();
  if (now - last > STALL_MS) postMessage(now - last);
  last = now;
}, TICK_MS);
