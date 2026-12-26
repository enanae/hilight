/** The files of the two lindera packs (Japanese with IPADIC, Chinese with CC-CEDICT): one WebAssembly file each, bundled by the build. */
import japaneseUrl from 'lindera-wasm-ipadic-web/lindera_wasm_bg.wasm?url';
import chineseUrl from 'lindera-wasm-cc-cedict-web/lindera_wasm_bg.wasm?url';
import type { ExpectedFile } from '../../downloads/fetch-checked';

// The sizes are those of the installed packages (tests/stated-sizes.test.ts).
export const IPADIC_WASM: ExpectedFile = { url: japaneseUrl, size: 17_750_350 };
export const CEDICT_WASM: ExpectedFile = { url: chineseUrl, size: 12_418_198 };
