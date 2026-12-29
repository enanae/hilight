# What Safari on an iPhone does differently

Most of our tests run in Chrome. Safari on an iPhone answers some touches in ways that Chrome never does, so a fault of this kind passes every other test. On 25 December 2026 Ane typed a level's name and the page stayed enlarged and cut off at the right. Chrome does not enlarge a page for a field, and the walks in the iPhone simulator had pressed with taps made by a script, for which Safari opens no keyboard.

## The list

Go through it before you build anything a reader types in, drags, holds or turns the phone with.

| What Safari does | What HiLight does about it | Where it is checked |
|---|---|---|
| Enlarges the page when a field with letters under 16 px is tapped, and leaves it enlarged | `src/styles/text-fields.css` sets the size of every field, at least 16 px on touch screens | `e2e/text-fields.e2e.mjs`, `tests/text-fields.test.ts`, `typing.js` |
| Changes typed words to the language of the keyboard, and gives the first one a capital letter | Every field says what is typed in it (`src/app/typing-help.ts`), and one for words being learned is never corrected | `tests/typing-help.test.ts`, `tests/text-fields.test.ts`, `typing.js` |
| Lays the keyboard over the page: the window keeps its height, and only the visible part (`visualViewport`) gets smaller | What must stay above the keyboard is placed by `visualViewport` | `typing.js`: the field is in view while it is typed in |
| Moves the whole page up for a field, and can leave it there when the keyboard has gone | `src/app/page-scroll.ts` puts the page back | `typing.js`: the page is where it was after the keyboard has closed |
| Pushes the page up so far that what stands above the field leaves the screen (the words found in Vocabulary's search), or leaves the field behind the keyboard (a note in Practice) | The place ends where the keyboard begins, and the page goes back to its top. On its side, the first 16 px can stay above the screen, so the place also begins below them (`src/app/components/use-out-of-sight.ts`) | `typing.js`: the words found begin on the screen; `e2e/vocab-search.e2e.mjs`, `e2e/text-fields.e2e.mjs` |
| Makes the letters of wide columns larger when the phone is turned on its side | `text-size-adjust: 100%` in `src/styles/base.css` | `safari-walk.js`, part `es-turned` |
| Has bars that come and go, so `100vh` is taller than what shows | `--screen-h` in `src/styles/base.css`, never `vh` in a rule | `safari-walk.js`: the app is as high as the window |
| Pulls the whole page along past its end | `overscroll-behavior` on the page and on every box that scrolls (`src/styles/native-touch.css`) | `tests/native-touch-css.test.ts`, `safari-walk.js`: each place pulled up, down and sideways |
| Enlarges the page at a quick second tap | `touch-action: manipulation` on what can be pressed (`src/styles/base.css`) | `safari-walk.js`: the page is not enlarged |
| Selects text or opens a menu of its own when something is held | `-webkit-touch-callout` and `user-select` in `src/styles/native-touch.css` | `safari-walk.js`: a button held |
| Lets a page make sound only from a press, and lists its voices in its own way | `unlockAudio` in `src/voice/play-sound.ts` starts the page's sound within the press, before the voice has the word ready; `readySoundInFirstPress` in `src/app/listen.ts` does so in the visit's first press, since a finger that slides over a phrase does not count as a press; `src/sound/speech.ts` picks among the voices listed | `listen.js`, for `es` and `ar` |
| Can lose the sound of Web Audio for good after another app or tab was open, while it says that it still plays (webkit.org/b/276687, 291892) | The voices are played as sound files (`src/voice/play-sound.ts`); HiLight's own short sounds rest while the page is out of sight (`src/sound/player.ts`) | `listen.js`: Listen after Settings and a minute in another app. The simulator has not shown the fault itself |
| Forgets a finger when the part it holds is moved in the document, so the lift never comes | A dragged row stays where it is in the document until the finger lifts, and the shown order is a style (`src/app/components/settings/held-order.ts`); a sheet follows the finger on the window too (`src/app/components/use-sheet-drag.ts`) | `e2e/level-drag.e2e.mjs`: no card is moved while one is held; `level-drag.js` |
| Has a notch and a line at the foot of the screen | `env(safe-area-inset-…)` | The pictures of `safari-walk.js`, upright and on its side |
| Drops the page's database while another app is open | `src/storage.ts` and `src/vocab/db.ts` open it again | `safari-walk.js`, part `es-reading`: Safari left and opened again |
| Blurs the top of an app opened from the Home Screen | `.blur-stopper` and `--top-blur` in `src/styles/base.css` | `tools/ios-probe/home-screen-top.js` on iOS 27, and by hand: [`phone-test-script.md`](phone-test-script.md) |
| Closes a page that holds too much memory | [`iphone-probe.md`](iphone-probe.md) | `pack-memory.js`, `long-book.js` |
| Empties `sessionStorage` when it loads a tab again whose process it had ended | Nothing that must survive that is kept there: only that "Delete everything" was asked for, across one reload (`src/delete-everything.ts`) | seen in the simulator, 26 Dec 2026 |
| May tell a page nothing when its tab is closed | A tab closed by hand must not be taken for a crash (`src/app/crash-guard.ts`) | `close-tab.js` in the iPhone simulator |

## The check

Two scripts walk through the app in the iPhone simulator with a real finger and the phone's own keyboard:

- `tools/ios-probe/typing.js` types in every text field, with the phone upright (`es`) and on its side (`es-side`). The fields are listed in `e2e/lib/text-fields.mjs`, and a unit test fails when a new field is missing there.
- `tools/ios-probe/safari-walk.js` opens every page, panel and sheet, and pulls and holds each (`es-reading`, `es-places`, `es-settings`). With `es-turned` it also turns the phone while they are open. **A new page or sheet gets a line in its `PARTS`.**

After every step the page must not be enlarged, moved, cut off or wider than the screen (`faults` in `tools/ios-probe/finger/page.js`). Any fault fails the run, and so does a walk that does not reach its end. Lines that begin with `FAULT` in the job's log say what was wrong and after which step.

When the job's log says that the finger never started, Xcode gave up on it three times on a Mac under load (`tools/ios-probe/finger/start.sh`): that is no fault of the app, and the part has to be run again.

They run by themselves every night on `dev` (asked for at 21:17 in Oslo in winter; GitHub starts them up to six hours late, so the answer comes between 22:30 and 04:30), and on each push to a release branch (**iPhone Safari check**, `.github/workflows/iphone-standing-check.yml`). A version is not published before that check has passed. To run one on your own branch, ask for it as in [`iphone-probe.md`](iphone-probe.md).

**Look at the pictures too.** The numbers say whether the page is in its place, not whether a sheet looks right in it.

## What the simulator cannot show

The Home Screen app, private browsing, larger text chosen in the phone's own settings, keyboards of other companies, and how a touch feels. These are tried on a real phone.
