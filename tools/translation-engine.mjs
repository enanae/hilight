/**
 * The app's own on-device translation engine (Bergamot, public/translation-engine) in Node, set up as
 * src/translate/bergamot.worker.ts sets it up: for the tools that translate many texts (tools/translate-glosses.mjs)
 * and for checks that need the app's own sentence translations (e2e/first-page.e2e.mjs).
 */
import fs from 'node:fs';
import vm from 'node:vm';

const ENGINE = new URL('../public/translation-engine/bergamot-translator-v0.6.0', import.meta.url).pathname;
const ALIGNMENT = { model: 256, lex: 64, vocab: 64 };
const SETTINGS = {
  'beam-size': '1', normalize: '1.0', 'word-penalty': '0', 'max-length-break': '128',
  'mini-batch-words': '1024', workspace: '128', 'max-length-factor': '2.0', 'skip-cost': 'true',
  'cpu-threads': '0', quiet: 'true', 'quiet-translation': 'true',
  'gemm-precision': 'int8shiftAlphaAll', alignment: 'soft',
};

/** The settings as the engine reads them: one indented line each. */
function settingsText() {
  const indent = '            ';
  return `\n${Object.entries(SETTINGS).map(([k, v]) => `${indent}${k}: ${v}\n`).join('')}${indent}`;
}

/** The engine started in `memory`. */
function startEngine(memory) {
  const context = vm.createContext({
    WebAssembly, console, TextDecoder, TextEncoder, performance, crypto: globalThis.crypto,
    setTimeout, clearTimeout, Promise, Date, Math, URL,
  });
  vm.runInContext(fs.readFileSync(`${ENGINE}.js`, 'utf8'), context, { filename: 'bergamot.js' });
  const wasm = fs.readFileSync(`${ENGINE}.wasm`);
  const log = [];
  return new Promise((resolve, reject) => {
    const module = context.loadBergamot({
      wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength),
      wasmMemory: memory,
      print: (line) => log.push(line),
      printErr: (line) => log.push(line),
      onAbort: () => reject(new Error(`engine aborted: ${log.slice(-5).join(' | ')}`)),
      onRuntimeInitialized: () => void Promise.resolve().then(() => resolve(module)),
    });
  });
}

/** One of the pair's model files, in the engine's memory. */
function alignedFile(bergamot, path, alignment) {
  const bytes = fs.readFileSync(path);
  const memory = new bergamot.AlignedMemory(bytes.byteLength, alignment);
  memory.getByteArrayView().set(bytes);
  return memory;
}

/**
 * A translator for one pair of languages, from the pair's folder of model files (as
 * github.com/enanae/hilight-translation-models holds them): `translate` gives a list of texts in the other language
 * (`html`: with the tags around each word carried over onto the words it turned into), and `memoryMb` says how much memory the engine has taken.
 */
export async function loadTranslator(from, to, models) {
  const pair = `${from}${to}`;
  const memory = new WebAssembly.Memory({ initial: 640, maximum: 32768 });
  const bergamot = await startEngine(memory);
  const file = (type, name) => alignedFile(bergamot, `${models}/${name}`, ALIGNMENT[type]);
  const vocabs = new bergamot.AlignedMemoryList();
  vocabs.push_back(file('vocab', `vocab.${pair}.spm`));
  const model = new bergamot.TranslationModel(from, to, settingsText(), file('model', `model.${pair}.intgemm.alphas.bin`), file('lex', `lex.50.50.${pair}.s2t.bin`), vocabs, null);
  const service = new bergamot.BlockingService({ cacheSize: 0 });

  function translate(texts, html = false) {
    const messages = new bergamot.VectorString();
    const options = new bergamot.VectorResponseOptions();
    let responses = null;
    try {
      for (const text of texts) {
        messages.push_back(text);
        options.push_back({ qualityScores: false, alignment: false, html });
      }
      responses = service.translate(model, messages, options);
      return Array.from({ length: responses.size() }, (_, i) => responses.get(i).getTranslatedText());
    } finally {
      messages.delete();
      options.delete();
      responses?.delete();
    }
  }

  return { translate, memoryMb: () => memory.buffer.byteLength >> 20 };
}
