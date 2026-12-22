// The worker of kiwi-parts.js: builds Kiwi step by step straight from the kiwi-nlp package (served by server.mjs at
// /probe/kiwi-nlp/), and after each step answers with the size of Kiwi's WebAssembly memory, so the page can tell
// that part from the rest of what the step cost (compiled code, the compiler's own memory, copies of files).
import initKiwi from '/probe/kiwi-nlp/build/kiwi-wasm.js';

let module = null;
let kiwi = null;
let id = null;
let memory = null;
const heapMb = () => (memory ? Math.round(memory.buffer.byteLength / 1048576) : 0);
const done = (did, extra = {}) => postMessage({ did, heapMb: heapMb(), ...extra });

const steps = {
  async compile({ wasm }) {
    module = await WebAssembly.compile(wasm);
    done('compiled');
  },
  async instantiate() {
    kiwi = await initKiwi({
      instantiateWasm: (imports, ready) => {
        WebAssembly.instantiate(module, imports).then((instance) => {
          memory = Object.values(instance.exports).find((value) => value instanceof WebAssembly.Memory) ?? null;
          ready(instance, module);
        });
        return {};
      },
    });
    done('instantiated');
  },
  write({ files }) {
    kiwi.FS.mkdir('model');
    for (const [name, bytes] of Object.entries(files)) kiwi.FS.writeFile(`model/${name}`, new Uint8Array(bytes));
    done('files-written');
  },
  build() {
    const started = performance.now();
    id = JSON.parse(kiwi.api(JSON.stringify({ method: 'build', args: [{ modelPath: 'model', modelType: 'knlm', loadMultiDict: false, loadTypoDict: false }] })));
    done('built', { ms: Math.round(performance.now() - started) });
  },
  removeFiles() {
    for (const name of kiwi.FS.readdir('model')) if (name !== '.' && name !== '..') kiwi.FS.unlink(`model/${name}`);
    done('files-removed');
  },
  split({ texts, keepText = true }) {
    const started = performance.now();
    let morphemes = 0;
    for (const text of texts) {
      const reply = kiwi.api(JSON.stringify({ method: 'tokenize', id, args: [text] }));
      if (keepText) {
        const answer = JSON.parse(reply);
        morphemes += (Array.isArray(answer) ? answer : (answer.tokens ?? [])).length;
      } else morphemes += reply.length;
    }
    done('split', { ms: Math.round(performance.now() - started), morphemes });
  },
};

onmessage = async (event) => {
  try {
    await steps[event.data.type](event.data);
  } catch (error) {
    postMessage({ did: 'failed', error: String(error) });
  }
};
