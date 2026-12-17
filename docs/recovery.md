# If a bad version ships

What to do when a release of HiLight breaks for readers. Written for the safety epic (story S14).

## What is never at risk

A reader's words, phrases, notes, practice records, books and settings live in IndexedDB and localStorage. The service worker only stores the app's own files, in caches whose names start with `hilight-app-`. Deleting those caches, or the worker itself, does not touch the reader's data. The analyser files are in a separate cache (`hilight-word-data`); recovery leaves that alone too, so nothing is downloaded twice.

## How an update normally reaches a reader

1. A push to `main` deploys (`.github/workflows/deploy.yml`). Every build makes a new `sw.js`, because the worker's cache name is a hash of the files.
2. When a reader next opens HiLight, the browser fetches `sw.js` past its HTTP cache, sees that it changed, and installs the new worker. The new worker stores all the new files before it does anything else. If any file fails to download, the install fails and the old version stays in use.
3. The new worker waits. The open page shows "A new version of HiLight is ready" with **Reload to update**. Nothing changes until the reader presses it, or until every HiLight tab is closed.
4. The new worker deletes the caches of older versions, except the last version that started well (kept in `hilight-versions`), and takes over.

`e2e/storage.e2e.mjs` (`anUpdateKeepsWordsPlaceAndSettings`) checks this whole path: words, reading place and a setting survive it.

## What a reader sees when a version cannot start

If the app's script fails before it draws its first screen (a file that did not load, an error while starting), or nothing is drawn within 25 seconds, the safe start screen in `index.html` takes the page: it says the words are still saved on the device and offers Try again, Save my words to a file, Open the previous version (when a version that started well is kept) and Report a problem. It uses none of the app's own code. The file it saves is a backup file (`backup: 1`, with the words, phrases and notes as stored and every stored value under `storage`) that Backups opens like any other. `tests/safe-start.test.ts` and `e2e/safe-start.e2e.mjs` keep it working.

## Checks around every deploy

`deploy.yml` opens the built files in Chrome before they go live (`e2e/release-check.e2e.mjs`: a new reader starts, marks a word and comes back; `e2e/safe-start.e2e.mjs`). After the deploy, `tools/live-check.mjs` opens the live site as a new reader, once the site serves the new commit (`version.json`). If the live check fails, the workflow deploys again the last commit whose deploy passed every check, by itself, and GitHub mails the owner that the run failed. It does not roll back a roll back.

To put an earlier commit back by hand, in about five minutes:

```
gh api -X POST repos/enanae/hilight/actions/workflows/deploy.yml/dispatches -f ref=main -f inputs[commit]=<sha>
```

A roll back skips the unit tests and the browser check (that commit passed them when it first went live), so that a test that depends on the date cannot block it. An older version reads what a newer one stored, because stored data only gains (`keeping-words-safe.md`, rule 1). The next push to `main` deploys as usual.

## Case 1: the new version has a bug, but the page still starts

Publish a fixed version. The quickest fix is to revert the bad merge on `main`:

```
git revert -m 1 <merge commit>
git push origin main
```

Readers get the fix through the normal path above. A reader who has the app open sees "Reload to update". Everyone else gets the fix the next time they open the app.

## Case 2: the page breaks before it can show "Reload to update"

The fixed worker installs, but it waits as long as a broken tab is open. On a phone, a Home Screen app can stay open in the background for days.

1. Publish the fix as in case 1.
2. Tell readers, wherever they can see it (the GitHub page, Discussions), to close HiLight fully and open it again: swipe it away on a phone, or close every tab on a computer.

If this case keeps readers stuck, a future release can make the worker take over at once with `skipWaiting()` on install. That trade-off is why it waits today: a running page then never mixes files from two versions.

## Case 3: the service worker itself is broken

Examples: it serves the wrong files, or it fails every request. Replace `src/service-worker.js` with this worker for one release. It removes itself, deletes only the app's own caches and reloads every open HiLight page from the network:

```js
// Emergency worker: remove the service worker and the app's cached files; the reader's data stays.
// The build fills these in (offline-plugin.ts); only PREFIX is used.
const CACHE = '__CACHE_NAME__';
const PREFIX = '__CACHE_PREFIX__';
const FILES = [/* __FILES__ */];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      let cleared = false;
      for (const name of await caches.keys()) {
        if (name.startsWith(PREFIX)) cleared = (await caches.delete(name)) || cleared;
      }
      await self.registration.unregister();
      // Only where a broken version was cleared: the reloaded page registers this worker again, and that time it finds nothing and reloads nothing.
      if (!cleared) return;
      for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
    })(),
  );
});
```

The build fills in the three placeholders, as for the real worker; `tests/recovery-doc.test.ts` checks that this block still builds.

While this worker is published, every page start registers it, and it removes itself again; that costs a moment and no reload. Leave it in place for a few weeks. Readers who do not open HiLight in that time still have the broken worker. Then restore the real worker in a normal release. The page registers it again on its next start.

## After any of these

- Walk the live site on a phone and a computer, as after any merge (see the project's memory notes on live walk-throughs).
- Write down what broke and which case it was, in this file, so that the next person has an example.
