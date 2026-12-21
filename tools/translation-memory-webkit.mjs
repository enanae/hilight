#!/usr/bin/env node
// TEMPORARY experiment (not to merge): the translation engine's worker alone in WebKit, translating again and again,
// with WebKit's memory after every 5 translations. Variants: --html (as the word panel asks), --plain.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const app = value('--app', 'http://127.0.0.1:4175/hilight/');
const dist = value('--dist', '/tmp/memory-site/hilight');
const count = Number(value('--count', '60'));
const html = args.includes('--html');
const worker = readdirSync(`${dist}/assets`).find((name) => name.startsWith('bergamot.worker') && name.endsWith('.js'));
const mb = () => {
  const lines = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n').filter((line) => /WebKit|webkit/.test(line));
  return Math.round(lines.reduce((sum, line) => sum + Number(line.trim().split(/\s+/)[0]) / 1024, 0));
};

const { webkit } = createRequire(import.meta.url)('playwright');
const browser = await webkit.launch();
const page = await browser.newPage();
await page.goto(app);
console.log('worker', worker, 'html', html, 'start', mb(), 'MB');
await page.evaluate(async ({ worker }) => {
  const get = async (url) => (await (await fetch(url)).arrayBuffer());
  const base = 'https://enanae.github.io/hilight-translation-models/esen/';
  const [glue, wasm, model, lex, vocab] = await Promise.all([
    fetch('translation-engine/bergamot-translator-v0.6.0.js').then((r) => r.text()),
    get('translation-engine/bergamot-translator-v0.6.0.wasm'),
    get(`${base}model.esen.intgemm.alphas.bin`),
    get(`${base}lex.50.50.esen.s2t.bin`),
    get(`${base}vocab.esen.spm`),
  ]);
  const w = new Worker(`assets/${worker}`);
  window.__w = w;
  window.__ask = (message) => new Promise((resolve) => {
    w.onmessage = ({ data }) => resolve(data);
    w.postMessage(message);
  });
  const started = await window.__ask({ type: 'start', glue, wasm, models: [{ from: 'es', to: 'en', files: [{ type: 'model', bytes: model }, { type: 'lex', bytes: lex }, { type: 'vocab', bytes: vocab }] }] });
  console.log(JSON.stringify(started));
}, { worker });
console.log('started', mb(), 'MB');
const SENTENCES = ['El niño caminaba despacio por la calle mientras su madre hablaba con la vecina.', 'No sabía si <b>quedarse</b> en casa o salir a buscar a sus amigos al parque.', 'Los soldados llegaron al pueblo cuando ya era de noche y todos dormían.'];
for (let i = 1; i <= count; i++) {
  const text = SENTENCES[i % 3].replace(/<\/?b>/g, html ? (m) => m : () => '');
  const reply = await page.evaluate(({ text, html, id }) => window.__ask({ type: 'translate', id, text, html }), { text, html, id: i });
  if (i % 5 === 0) console.log(`MEMORY after ${String(i).padStart(3)} ${mb()} MB, engine ${Math.round((reply.memoryBytes ?? 0) / 1048576)} MB${reply.type === 'failed' ? ` FAILED ${reply.error}` : ''}`);
}
await page.waitForTimeout(10_000);
console.log('rest', mb(), 'MB');
await browser.close();
