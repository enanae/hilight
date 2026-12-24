/** What `work` gives if it is done within `ms`; undefined when it is late, or fails by then. The work itself goes on. */
export function inTime<T>(work: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve) => {
    const late = setTimeout(() => resolve(undefined), ms);
    void work.then(
      (done) => {
        clearTimeout(late);
        resolve(done);
      },
      () => {
        clearTimeout(late);
        resolve(undefined);
      },
    );
  });
}
