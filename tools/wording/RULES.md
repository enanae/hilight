# Wording rules for every piece of text a reader sees

These are Ane's rules for HiLight's wording. The nightly wording check and any
wording review read every button, label, tab, menu, message, help text,
setting, empty state, aria label and site page against them.

## The rules

1. **Use the word a reader already expects.** Every label and sentence uses the
   common word or phrase that other reading and language apps (LingQ, Kindle,
   Apple Books, Anki, iOS) or plain speech use for the same thing. Never a
   coined term. Test: would a new user guess what this means? If unsure, name
   what LingQ, Kindle, Anki or iOS call it, and use that.
2. **Plain, normal English, in full sentences.** No clipped or telegraphic
   text, no cryptic shorthand, no scare quotes around ordinary words, no
   arrows or symbols standing in for words, no invented phrases. Say who does
   what and why.
3. **Words never to use:**
   - "quiet" or "quieter" (reads as AI-written).
   - "meaning" for a definition: say "definition".
   - "Say it", or "Recognise", "Remember", "Choose" and "Produce", for the steps of Practice: say what to do, as Practice does: "Pick the definition", "Remember the definition", "Pick the word", "Remember the word" (`src/practice/steps.ts`).
   - "line" for a level mark: say "highlight", "mark" or "underlined".
     ("line" for a line of text is fine.)
   - "Back" for undoing the last practice answer: say "Undo".
4. **The words must set the right expectation (Ane, 8 Dec).** After reading a
   label or sentence, what would a reader expect to happen, or to see? Check
   that the app does exactly that. Example: "Your books" makes a reader expect
   all their books, but the list only keeps the last six opened, so it is
   "Recent books". A familiar word that promises the wrong thing is a slip.
5. **Settled names stay settled.** The renames already approved are listed
   below. Do not undo or re-argue them; catch text that still uses the old
   word.
6. **A message about a problem says what happened, what HiLight does about it
   and when, and what the reader can do (Ane, 15 Dec).** No vague promises:
   "HiLight will try again" leaves the reader asking what, and when. Say it:
   "It tries again every 20 seconds." No "something went wrong" or "could not
   …" without a next step the reader can take. `compare.mjs` flags these
   anywhere in the text, old or new, so a vague line already in the app is
   caught too (this one had been there since 9 Dec and was read as fine).

7. **Things never act as if they have feelings or intentions (Ane, 15 Dec).**
   A book, file, word, dictionary, setting, phone or share sheet does not say,
   want, wait, answer, decide or keep. Make HiLight or the reader the one who
   acts, or leave the subject out. Ane's examples: "The book opened on…" becomes
   "Opened the book on…"; "The file did not say its language" becomes "Could not
   read the language from the file". Lines with no subject, like "Opened the
   book on page 3.", are fine. "The book did not say its language" shipped past
   the automatic check; since then every string was read by hand (thread
   "Review every sentence in the app by hand").
   Browsers, systems and devices are things too (Ane, 28 Dec: "safari is not
   an actor"): not "Safari can delete your words" but "Words saved in Safari
   may be deleted". Companies such as Apple or GitHub are people and may act.
   The hints in patterns.mjs catch only common shapes of this, so a line they
   pass is not proven fine: every sentence is still read by hand.
8. **Things do not own things (Ane, 17 and 18 Dec).** "The book's words" reads
   oddly; write "the words in this book". Write "in", "on", "of" or "for"
   instead of a possessive on a book, word, verb, page, chapter, language, file
   or row: "the page for a word", not "a word's page"; "the row of endings for
   the verb", not "the verb's row". "Its" and "their" on things count too:
   "told apart by their vowels" was a slip. Rule 7 also covers verbs of plain
   movement when a thing is the subject: "A book opens", "An update downloads",
   "Practice offers" were all slips in the 2.1.0 notes.
9. **Nothing that sounds machine-written (Ane, 18 Dec).** No "of their own",
   "HiLight's own", "picked out", "sits over", "a plain screen", "at a
   glance", and none of the usual AI words (seamless, effortless, journey,
   unlock, dive in). Say what happens in the words a reader would use.
10. **One spelling per word in one text (Ane, 18 Dec).** "Practise" beside
   "Practice" reads as a slip. HiLight writes "Practice" everywhere.

**Automatic hints.** tools/wording/patterns.mjs flags lines for rules 7 to 10;
`node tools/wording/check-text.mjs <file>` runs it on release notes, README or
site pages, and compare.mjs runs it on app text. The lines Ane caught are its
test cases (tests/guards/wording-patterns.test.ts). A flag is a reason to read
the line again, not a verdict, and a clear check never replaces the read by hand.

## Settled words (approved 6 and 7 Dec 2026)

| Use | Not |
| --- | --- |
| bottom bar | footline |
| menu | desk (the desk look stays) |
| Recent books (the last six books opened) | shelf, Your books |
| Context, Test, Define, Forms (word panel tabs, since the 9 Dec tabs round) | In context, Test yourself, Other forms (older tab names) |
| Ignore, Ignored, Stop ignoring | Not for me, Give back |
| reading session | sitting |
| language pack | word data, word list |
| Other levels | off the path |
| Same as device | |
| Seen | Met |
| not practised | out of practice |
| still unknown | unmarked |
| Reading log (menu and page) | Diary, Reading diary, History (Ane's PO, 14 Dec: one name per place) |
| Backup (menu), Backups, Back up now, Restore from backup | Copies, Save a copy |
| Recent changes | Changes |
| About HiLight | Where HiLight comes from |
| Thicker underlines | Stronger marks |
| Most overdue first, due now | Longest waiting first |
| Marked Known at a chapter end (Sort list, Ane 15 Dec) | Marked known in one go, Marked known in bulk |
| Privacy | What leaves this device, What HiLight sends |
| Send feedback | Say hello |
| What's new | What changed |
| Justify text | Even right edge |
| Home | Start page |
| Also seen as | Also met as |
| Download definitions ahead | |

Kept on purpose: Warm up, Try on your book, Read on, Your place, Looked up
again, Fix, Produce, Undo, Sort, Forget, Edits (Settings tab).

## How to sort what you find

- **Clear slip:** text that breaks a rule above, or uses an old word from the
  table, where the fix is obvious and changes no settled name. Fix it.
- **Judgement call:** a rename of a settled or well-known name, a wording that
  could go more than one way, or anything in a tab, pill or menu tile (Ane
  wants those kept short and thought through). List it for Ane with a
  recommended choice. Do not change it.

Code names (class names, file names, ids) are not reader text and are left
alone. Tests that look for the old text are updated with the fix.
