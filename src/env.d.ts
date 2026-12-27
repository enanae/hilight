declare const __APP_VERSION__: string;
/** The commit of a dev site build (vite.config.ts); empty in every other build. */
declare const __DEV_COMMIT__: string;

interface Window {
  /** Set by index.html's safe start script: the app calls it once its first screen is drawn. */
  __hilightStarted?: () => void;
}

declare module '@diffusionstudio/piper-wasm/build/piper_phonemize.js' {
  const createPiperPhonemize: (options: Record<string, unknown>) => Promise<unknown>;
  export default createPiperPhonemize;
}
