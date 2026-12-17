/**
 * Workers that hold hundreds of MB while they run: the Korean and Japanese language packs (Kiwi near 670 MB at its
 * peak) and a built-in voice (Supertonic about 450 MB). iOS closed the page at about 1,060 MB (14 Dec 2026), so at
 * most one of them runs at a time: one that starts puts the others to sleep first. A sleeping worker starts again
 * when it is next asked, from what it keeps on the device.
 */
export interface BigWorker {
  readonly running: boolean;
  /** End the worker now unless it is answering; it starts again when next asked. */
  sleepNow(): void;
}

const workers = new Set<BigWorker>();

/** Count the worker among the big ones; the function returned stops counting it. */
export function registerBigWorker(worker: BigWorker): () => void {
  workers.add(worker);
  return () => void workers.delete(worker);
}

/** Put every other big worker to sleep before `starting` starts. */
export function makeRoomFor(starting: BigWorker): void {
  for (const worker of workers) if (worker !== starting && worker.running) worker.sleepNow();
}
