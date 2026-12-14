/** foliate-js ships no types; HiLight uses only its MOBI reader (src/import/kindle.ts). */
declare module 'foliate-js/mobi.js' {
  export class MOBI {
    constructor(options: { unzlib: (data: Uint8Array) => Uint8Array | Promise<Uint8Array> });
    open(file: Blob): Promise<unknown>;
  }
}
