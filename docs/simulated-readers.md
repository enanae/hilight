# Testing with simulated readers

A simulated reader is a Claude agent that uses HiLight as one particular person would. It sees only pictures of the screen, and it presses, holds and types on a device that we give it. We rely on these readers to learn how HiLight is used, so the tool behind them has one main job: a reader must not know anything that a person in their place could not have seen.

## Run a test

1. **Build the version** to test:
   ```bash
   node e2e/simulated-reader/build-version.mjs --out /tmp/one
   ```
2. **Record the dictionary** for the pages the reader will read, once per book. The device answers with Wiktionary's real definitions. One that is not recorded yet has to be fetched, and that takes seconds that a real reader would not have waited.
   ```bash
   PROBE_LANGUAGE=es PROBE_WORDS=60 PROBE_CHAPTERS=2 PROBE_RECORD=/tmp/es.json.gz node e2e/run.mjs --reuse --files=chapter-ahead-probe.e2e.mjs
   ```
   For Chinese, Japanese, Korean and Thai it reads the book with the language pack, as a reader who agrees to download it. A reader who says no meets words divided in other ways, and some of those will have to be fetched.
3. **Start the device:**
   ```bash
   node e2e/simulated-reader.mjs --version one=/tmp/one --language es --setup iphone-15 --dictionary /tmp/es.json.gz --record /tmp/record-1
   ```
   It prints two addresses: the reader's, and one for you. The top of `e2e/simulated-reader.mjs` lists the choices, such as other devices, a date, or a reader with months of saved words.
   The files for sentence translation and the voices for Listen are fetched from HiLight's own hosts when the reader asks for them, and kept in `e2e/.artifacts/reader-downloads`.
4. **Start the reader** as a new agent. Give it who it is, what it wants to do, and the reader's address. Opening that address shows it everything it can do.
5. **Stop the device** with Ctrl-C (or `kill` with the number of its process) when the reader is done. New dictionary answers are saved then, and the tool prints what the walk asked of the reader's thumb, fingers and eyes (see below).

## What the reader may be given

The tool closes its own doors, but it cannot know what else the agent can reach. So the agent that plays a reader:

- gets the reader's address, and may only open that address and look at the pictures it names;
- does not get the repository, the project's files or memory, the folder of the record, or your address;
- is not told what the test is about, which version is new, or that faults may have been put in.

An agent that is started from a project thread is given some of the owner's messages anyway, and one of the type general-purpose gets `CLAUDE.md` too (seen on 28 December 2026). So start readers as the type Explore, ask each at the end what it knew beforehand, and say so in the report.

Use a new agent for each reader. One that has worked on HiLight already knows where things are.

## What the reader gets back

After every press the reader gets a sentence about the wait, such as "The screen began to change at once, and stood still after 2.4 seconds", and one or more pictures: each that stayed on the screen long enough to be noticed, and the screen as it is now. Without the sentence a slow answer could not be noticed at all, because a picture does not show how long it took.

## What is recorded

`actions.jsonl` in the folder of the record has one line per press: when, in which task and version, what was pressed, how long until the screen changed (`changedAfterMs`) and stood still (`stillAfterMs`), how the text and the pressed button moved, and the pictures. What the reader said aloud and errors in the page are there too. The saved words are written down at the start of each task and at the end.

`dictionaryPagesFetched` names the words whose definitions were not in the recorded dictionary at that press, so that they had to be fetched. A wait for the definition of one of them says nothing about HiLight, so leave it out when you judge. HiLight also looks up the next words ahead, so the fetched word is often not the one that was pressed. The reader is not told: readers who were told excused every slow definition. When it happens often, record the dictionary first (step 2).

At your address, `/state` and `/eval?js=` look inside the app. They are closed from the reader's first `/task` until `/done`. `/later?days=3`, `/network?on=0`, `/wipe` and `/savestate?path=` set the scene, and `/info` says where everything is.

## What a walk asks of thumb, fingers and eyes

Every walk is measured with [the thumb simulation](thumb-simulation.md), [the keyboard simulation](keyboard-simulation.md) and [the eye simulation](eye-simulation.md). Nothing has to be turned on. The result is printed when the device is stopped, for each task and with the hardest single presses. To see it again, or to put two walks through the same tasks side by side:

```bash
node e2e/simulated-reader/strain-report.mjs /tmp/record-1
node e2e/simulated-reader/strain-report.mjs /tmp/record-before /tmp/record-after
```

- **Thumb** counts what every press, hold, slide and scroll costs, in easy presses: 3 is as much work as three presses on a large button where the thumb rests. **Out of reach** is how many of them make the reader move the phone in the hand.
- **Fingers on the keys** is the same for the keys a laptop reader pressed, with the left hand on the keys and the right on the mouse. Clicks are not measured.
- **Eyes** is how many seconds the reader spends looking for the buttons they pressed. A button pressed for the first time is looked for on the whole screen. After that the reader knows where it is. Reading, and looks that end without a press, are not in it.
- With two walks, the second is shown with the first as 100, and it is called easier or harder only when that is so in 95 of 100 tries.

The presses are the ones the reader made, wrong ones too. So two readers differ also where the design is the same: read what each did before you put a difference down to the design. All three are estimates that have not been checked against real people. Thumb and eyes are measured on `iphone-15` and `iphone-home-screen`, because the simulations know the size of those screens. On other devices the column shows "-".

What stood on the screen at each press is kept in `scenes.jsonl.gz`, in the folder of the record.

## Comparing two versions

Give `--version` twice:

```bash
node e2e/simulated-reader.mjs --version before=/tmp/one --version after=/tmp/two --record /tmp/record-1
```

The reader uses one, says `/next`, and uses the other on a device with nothing on it. The order is drawn by lot each time. The reader is not told which is which, and neither are you: the record only says version 1 and 2. Judge the answers first, and then open `which-version.json`.

## A reader who does not know the language

Claude reads every language in HiLight, so a simulated reader follows the story even when a definition is missing or wrong. To test definitions, hide the words that the reader is not meant to know behind invented ones:

```bash
python3 -m venv /tmp/fonts && /tmp/fonts/bin/pip install fonttools brotli wordfreq
/tmp/fonts/bin/python e2e/simulated-reader/invent_words.py --book public/starters/de.epub --language de --knows 800 --build /tmp/one --out /tmp/invented
node e2e/simulated-reader.mjs --version one=/tmp/one --invented /tmp/invented --language de --record /tmp/record-1
```

"Meine Schwester schläft" is then drawn as "Meine Schwosfop schritb", in the book, in the definitions and in Vocabulary. The reader can only understand "Schwosfop" from the definition "sister" or from the rest of the sentence. HiLight itself still works with the real words, and an invented word that the reader types reaches it as the real one. The words the reader knows are the most used ones of the language (`--knows`), names, and words that look the same in English.

- `words.json` in the folder says which invented word stands for which real one. The reader must not see it.
- It works for Danish, Dutch, English, Finnish, French, German, Indonesian, Italian, Norwegian, Portuguese, Spanish and Swedish. Other languages have letters in several font files, or no letters that could be changed one by one, and are refused.
- `invent_words.py` names the few words of the book that it could not hide. A related word that is not in the book may also show its real letters, for instance under Family.
- Make the words again for each new build, because they are drawn by that build's fonts.

## A reader who comes back

At the end of a session the reader is asked for `/remember`: one or two sentences about what they would still know in a few days. After `/done`, the record keeps their device as they left it. Start the next session with a new agent:

```bash
node e2e/simulated-reader.mjs --version one=/tmp/one --returns /tmp/record-1 --after-days 4 --record /tmp/record-2
```

The device has the reader's books and saved words, its date is four days later, and its size, language, theme and invented words are the same as last time. The reader's address tells them how long it has been and gives them their own note, and nothing else. To see how HiLight changes for a reader who gets a new version, give `--version one=` another build.

## Known faults put back in

To see how many faults the readers find, build a second version with faults that we know about:

```bash
node e2e/simulated-reader/build-version.mjs --out /tmp/two --faults <name>,<name>
```

Each fault is a patch in `e2e/known-faults/`, named after the fault and made with `git diff`. Build both versions from the same commit (`--commit`), so that the faults are the only difference. When the app has changed so much that a patch no longer fits, `build-version.mjs --check` names it. Either renew the patch or build from the commit it was made for.

## What the device cannot show

- It is Chromium, with the sizes and touch of a phone or tablet. Safari's own behaviour is tested in other ways ([`iphone-probe.md`](iphone-probe.md)).
- There is no keyboard on the screen while the reader types.
- Translations on the device cannot be downloaded.
