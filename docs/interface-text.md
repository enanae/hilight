# The text a reader sees

How to write, find and check a button, a label, a message or any other text in HiLight. For the reasons, see style guide [2.9](style-guide.md).

## Write it

1. Follow [`tools/wording/RULES.md`](../tools/wording/RULES.md): ten rules, and a table of settled words ("Backup", not "Copies"). The rules most often broken:
   - Use the word a new reader would expect, the one other reading and language apps use. Never make up a name.
   - Write full, plain sentences. HiLight is only in English, and many readers are not native speakers.
   - Things do not act or own: "Opened the book on page 3", not "The book opened on page 3".
   - A message about a problem says what happened and what the reader can do.
2. Use the name the place already has. One place has one name everywhere: in the menu, on its page, in messages and in Help.
3. Say "tap" on a phone and "click" on a laptop.
4. Write each number as `src/app/` does elsewhere (`formatCount`), and write the singular too: "1 word", "2 words". What each number counts is in [`numbers.md`](numbers.md).

A rename of a well-known name, a tab or a menu tile is Ane's choice: propose it, do not make it.

## Find it

There is no list of all the text: it stands in the code, beside what it belongs to.

- Search for the words themselves: `grep -rnF "Back up now" src`. A message put together from parts is found by a part of it that never changes.
- Not sure which file draws a place? See "Inside `src/app/`" in the [README](../README.md).
- Many tests look for the text too. Before you change it: `grep -rnF "Back up now" tests e2e`, and change them in the same pull request.
- To read all of it at once:
  ```bash
  npm install --prefix /tmp/ts5 --no-save typescript@5
  node tools/wording/extract.mjs --ts /tmp/ts5/node_modules/typescript/lib/typescript.js --out /tmp/text.jsonl
  ```

## Check it

- `node tools/wording/compare.mjs <before> <after>` lists the text that is new between two such files and points at lines worth reading again. A line it does not point at still has to be read.
- `node tools/wording/check-text.mjs <file>` does the same for release notes and site pages.
- Look at the text on a phone 320 px wide and at the largest text size: a button must not grow past the screen, and nothing may be cut off.
- Before a version goes to `main`, the check "unread-text" stops it when any text has not been read by hand (`tools/wording/unread.mjs`).

Until 25 December 2026 this file listed every text in the app of 26 November, with lines of code that have long been moved. It is in the history of this file: `git log -- docs/interface-text.md`.
