# The dev site

Ane, 25 Dec 2026: "can we open a dev webpage i can test through github io?" and "make sure no user ends up on it by mistake".

The dev site is the newest work on the branch `dev`, on a web address of its own. It is for testing on a phone or a computer before a version is released.

## Why it has an organisation of its own

A browser keeps one storage for each host name, whatever comes after the slash. A page anywhere under `enanae.github.io` could read, change and delete the words and books of the live site there, also from a second repository. So the dev site is in the repository `hilight` of a separate GitHub organisation, which gives it another host name (`<organisation>.github.io/hilight/`). The browser then keeps the two apart by itself: databases, stored settings, offline copies and service workers. The app needs no other names for what it stores, and what Ane tests is the app that readers will get.

## How it is updated

- The organisation's repository holds one workflow, [`tools/dev-site/caller.yml`](../tools/dev-site/caller.yml). Its timetable asks for a run of [`dev-site.yml`](../.github/workflows/dev-site.yml) from the branch `dev` here every fifteen minutes, but GitHub starts far fewer: in the first night (25 to 26 Dec 2026) builds were about four hours apart. The commits "Take up dev …" in that repository show when each build began and from which commit.
- When there is a new commit on `dev`, that commit is built, opened in a browser as a new reader, and published there. When the build or the check fails, the last dev site stays up.
- The workflow has the rights of the organisation's repository only. It cannot change this repository or the live site.
- To test something just merged, press **Run workflow** under Actions in the organisation's repository, and compare the commit on the start page.
- If the timetable stops, commit any small change to the workflow file there. That started it on 25 Dec 2026, when it had not run once in four hours.

## What differs from the live site

Only what [`tools/dev-site/mark.mjs`](../tools/dev-site/mark.mjs) and `__DEV_COMMIT__` add, both of them only in a dev site build:

- On a device's first visit, a page says that this is the test version, with a main button to the real HiLight and a smaller one into the test version.
- The name is "HiLight dev" in the tab and on the Home Screen, and the icon is blue.
- The start page shows the commit and a link to the real HiLight, where the tagline is on a laptop (on a phone once there is a book on the shelf, because there is no room before that). Help shows the commit too. Nothing is added to the reading page.
- Search engines are asked to leave out every page, and there is no sitemap.
- No visit is counted (`src/app/visit-count.ts` counts only on the live host).

Do not link to the dev site from the live site, the website pages or the README.

There is no code to type at the door. The files of a site without a server are open to anyone, so a code would not protect anything, and every test would have to pass it.

## The Home Screen test

`home-screen-test/` on the dev site ([`tools/dev-site/home-screen-test.html`](../tools/dev-site/home-screen-test.html)) shows whether an iPhone copies cookies when a page in Safari is added to the Home Screen. It uses made-up words in cookies that only that folder can read. Take it away again when the question is answered.

## Tests and simulated readers

The first page is left out in a browser driven by a program (`navigator.webdriver`). To leave it out in any other browser, store `dev-site-opened` = `yes` in `localStorage` before the page loads.

To make a dev build by hand, in a checkout of its own because files are changed in place: `node tools/dev-site/mark.mjs && HILIGHT_DEV_COMMIT=$(git rev-parse --short=7 HEAD) npm run build`.

## Trying it with real words, and starting empty

On the live site: Settings, Data, make a backup. On the dev site: **Restore from backup** on the start page. To start empty again: Settings, Data, **Delete everything**. This deletes only what is on the dev site.
