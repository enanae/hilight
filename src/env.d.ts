declare const __APP_VERSION__: string;

interface Window {
  /** Set by index.html's safe start script: the app calls it once its first screen is drawn. */
  __hilightStarted?: () => void;
}

declare module '@diffusionstudio/piper-wasm/build/piper_phonemize.js' {
  const createPiperPhonemize: (options: Record<string, unknown>) => Promise<unknown>;
  export default createPiperPhonemize;
}

/** WebAssembly built with its largest functions padded (padded-wasm-plugin.ts): the built file's address, as with ?url. */
declare module '*.wasm?padded-url' {
  const url: string;
  export default url;
}
