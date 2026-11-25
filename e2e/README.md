# End-to-end tests

The built app in headless Chrome, driven the way a person uses it: real taps, long presses, clicks and keys, at phone size (375 × 812) unless a test says otherwise.

```bash
npm run e2e                     # build, then run every test
node e2e/run.mjs --reuse        # skip the build, serve the last one (e2e/.artifacts/build)
node e2e/run.mjs --dist         # serve dist/ as it is
node e2e/run.mjs gap vertical   # only tests whose "file:name" contains one of these
E2E_DEBUG=1 node e2e/run.mjs …  # print every DevTools command
```

The run takes about 30 seconds. It needs Google Chrome or Chromium: the macOS application, `google-chrome`, `chromium` or `chromium-browser` on the PATH, or `CHROME_PATH`. Without one it prints a message and exits with code 77, which CI can treat as skipped. Exit codes: 0 passed, 1 a test failed, 2 the setup failed, 130 interrupted.

## How it works

1. `run.mjs` builds the app with `vite build` into `e2e/.artifacts/build` (not `dist/`, which may hold other files), serves it with `vite preview` on a free port, and writes the test books into a temp folder (`fixtures/books.mjs`, texts written for the tests).
2. It starts Chrome headless with a throwaway profile and talks to it over one WebSocket with the DevTools protocol (`lib/cdp.mjs`, Node 22's built-in `WebSocket`; no npm packages).
3. Each test gets fresh tabs with the app's storage cleared (`ctx.newPage`). Books are opened through the app's own file input (`DOM.setFileInputFiles`).
4. Every request is intercepted (`lib/network.mjs`): the app's origin goes to the server, Wiktionary is answered from `fixtures/wiktionary.json`, Google Fonts with nothing, and anything else is failed and fails the test.
5. A failed test leaves a screenshot and a log (stack, console errors, blocked requests) in `e2e/.artifacts/failures/`. Chrome, the server and the temp folders are removed at the end, also after Ctrl-C.

## Adding a test

Export an `async function` from a file `e2e/<area>.e2e.mjs`; tests run in the order they are written. It receives `ctx`:

- `ctx.newPage({ width, height, mobile })` opens a tab (phone size and touch by default). The `Page` (`lib/page.mjs`) has `goto`, `reload`, `evaluate(fn, ...args)`, `waitFor(fn, options, ...args)`, `click(x, y)` (a finger tap on a phone-size page), `longPress`, `rightClick`, `key(name, { shift })`, `clickButton(name, { within, partial })`, `wordRect(text, nth)`, `openBook(path)`, `counts()`, `tapOutsidePopup()`, `setOffline`, `clearStorage`, `allowDownloads(dir)`, `screenshot(path)`, `memory()`.
- `ctx.books` (`spanish`, `arabic`, `japanese`, `large`), `ctx.appUrl`, `ctx.server` (`stop()`; it is started again after the test), `ctx.tempDir()`, `ctx.measure(name, value, unit)` for numbers printed at the end.

In the page, `window.__e2e` has small helpers for the reader's shadow root: `words(text)`, `rect(el)`, `inView(el)`, `firstVisible()`, `counts()`, `levelsOf(word)`, `button(name, within)`, `popup()`.

Find elements by role, accessible name and data attributes (`.hl-word`, `data-level`, `data-name`, `role="dialog"`), not by layout classes. A test that shows an app defect stays as it should be and is listed in its file's `knownDefects` export with the reason: it is reported as `KNOWN` and does not fail the run, and once it passes it is reported as `FIXED?` and fails the run until the entry is removed.
