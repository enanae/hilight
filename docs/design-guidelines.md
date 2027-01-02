# HiLight design guidelines

These guidelines explain the thinking behind HiLight's design. They come from research traditions in psychology, human-computer interaction and information design. Every design round, build and audit should use them.

The [style guide](style-guide.md) says **what** HiLight looks like and where things go. This page says **why** some designs work better than others, and gives a question to check each design against. When the two disagree on a detail, the style guide wins, because it records what Ane decided.

How to use this page:
- **Before drawing:** read the check questions below, and name the principles your design relies on in its brief or studies page.
- **While drawing:** use the app's own sizes, icons and parts. Every drawing passes `node tools/drawing-check.mjs` before Ane or a reader sees it ([how](drawing-check.md)).
- **During an audit:** go through the check questions for every screen you changed.
- **When writing to Ane:** use the plain names in the headings. If you cite a source, give the author's name, as in the headings.

---

## The check questions

Ask these of every screen. Each one links to its principle further down.

1. Does the picture do the work, or does the reader have to hold things in their head? ([1](#1-let-the-picture-do-the-work))
2. Can the reader see what they can do, and see that it worked? ([2](#2-show-what-can-be-done-and-whether-it-worked))
3. Is each kind of visual difference (position, length, colour, shape) used for the job it is best at? ([3](#3-pick-the-right-visual-difference-for-the-job))
4. Does the screen give an overview first, with details only when asked for? ([4](#4-overview-first-details-when-asked))
5. Does the reader act on the thing itself, and see the result at once? ([5](#5-act-on-the-thing-itself))
6. Does the layout use the body's sense of space: near and far, inside and outside, a path with steps? ([6](#6-use-the-bodys-sense-of-space))
7. Could the reader try it and watch what happens, instead of reading how it works? ([7](#7-let-readers-try-it-instead-of-reading-about-it))
8. Does it guide a beginner without slowing down someone who knows the app? ([8](#8-guide-beginners-without-dumbing-down))
9. Is every explanatory sentence earning the attention it costs? ([9](#9-every-sentence-costs-attention))
10. Can the reader pick from what they see, instead of having to remember it? ([10](#10-let-readers-recognise-instead-of-remember))
11. Is there a reason the reader should slow down here? If so, is the design making them? ([11](#11-when-slower-is-better))
12. Can you see which things belong together from the space alone, without lines or boxes? ([12](#12-group-with-space))
13. Is there one thing on the screen that clearly leads, with everything else a step back? ([13](#13-one-thing-leads))
14. How many choices does the reader face at once, and could the rarely used ones wait a step? ([14](#14-few-choices-at-a-time-in-small-groups))
15. Does every line, box, shade, icon and text style on the screen carry information? ([15](#15-cut-visual-noise))
16. Does every movement show where something came from, where it went, or that a touch landed, and is it over before the reader wants to act again? ([16](#16-motion-shows-what-changed))
17. Is everything the screen says true, and does it say so when HiLight is unsure? ([17](#17-say-only-what-is-true))

Principles 12 to 15 are about **space, tidiness and mental effort**: how much a screen asks the reader to sort out before they can use it. The [clutter count](#the-clutter-count) after them turns them into numbers an audit can check.

---

## 1. Let the picture do the work

**Where it comes from:** external cognition and the representational effect (Zhang and Norman, 1994; Scaife and Rogers, 1996; Hutchins on distributed cognition).

**What it says:** the same problem gets easier or harder depending on how it is shown. Zhang and Norman gave people versions of the Tower of Hanoi puzzle with exactly the same rules but different pictures, and solving times differed a lot. A good picture lets the eyes do work that would otherwise sit in working memory.

**Why it matters in HiLight:** the reader's working memory is already busy with a foreign language. Every bit of decoding the interface asks for is taken away from the book.

**Do:** show where a reader stands as a picture. The practice start shows one bar with a key in words instead of a paragraph about how many words are known (grey-text round, 1A).

**Don't:** state a fact in a sentence that the reader has to turn into a picture in their head, such as "You know 57 of the 80 words in this chapter, and 12 more are Learning".

**Check:** cover up the text. Can the reader still tell roughly what the screen says?

**Style guide:** 2.12 (show it; don't explain it in small grey text).

## 2. Show what can be done, and whether it worked

**Where it comes from:** Don Norman, *The Design of Everyday Things*: affordances and signifiers, knowledge in the world versus knowledge in the head, and the gulfs of execution and evaluation.

**What it says:**
- A thing's shape should show what you can do with it.
- Knowledge "in the world" (visible on screen) is easier to use than knowledge "in the head" (remembered).
- Two gaps break trust: not seeing what to do next (the gulf of execution), and not seeing whether it worked (the gulf of evaluation).

**Why it matters in HiLight:** a reader who marks a word needs to see at once that the mark stuck, or they stop trusting their word list.

**Do:**
- Make every action look like a button with a fill (style guide 2.3).
- Keep a pressed button exactly under the finger, so pressing again needs no search (2.1).
- Show a change where it happened: the word changes its highlight the moment it is marked.
- Name an Undo by what it undoes, so the reader sees what will be reversed.

**Don't:**
- Use underlined or grey text as a secret button.
- Give a button a label that promises something other than what it does. "Your books" promised all books when the screen showed only recent ones (wording check, 8 Dec).

**Check:** after pressing it, can a new reader say what happened without being told?

**Style guide:** 2.1, 2.3, 2.7, 2.9.

## 3. Pick the right visual difference for the job

**Where it comes from:** Jacques Bertin's *Semiology of Graphics* (visual variables: position, size, colour, shape and so on); Cleveland and McGill's ranking of how accurately people read each one; Anne Treisman's work on features we notice before reading anything (preattentive features).

**What it says:**
- Each kind of visual difference is good at a different job.
- People compare **position** and **length** most accurately. Colour hue is poor for amounts but good for telling kinds apart.
- Colour, size and position are seen before anything is read, so they decide what the eye goes to first.

**Why it matters in HiLight:** the reading page already relies on this. A yellow highlight (Learning) and a lilac underline (Unknown) are seen before the word is read.

**Do:**
- Use colour for **kind** (which level), and length or position for **how much** (a share bar, a chapter's length bar in Contents).
- Keep each colour to one meaning (style guide 2.5), so it can be read before thinking.

**Don't:**
- Show amounts with colour shades alone.
- Use the Learning yellow for decoration or a chosen state. It then stops meaning Learning.
- Let colour say something alone. About 8% of men with European background have trouble telling red from green ([Birch 2012](https://doi.org/10.1364/JOSAA.29.000313)). Add a word, a shape or a position, and look at the screen in grey.
- Treat dark as light turned around. In proofreading tests people were more accurate with dark text on light, most of all with small letters ([Piepenbrock 2013](https://doi.org/10.1080/00140139.2013.790485)), so small text in dark needs extra care.

**Check:** what does the eye go to first on this screen? Is that the most important thing?

**Style guide:** 2.5, part 5 (colour).

## 4. Overview first, details when asked

**Where it comes from:** Ben Shneiderman's "overview first, zoom and filter, then details on demand"; Edward Tufte's small multiples (the same small chart repeated, so differences stand out) and data-ink (every mark on the page should carry information).

**What it says:** start with the whole picture, let people narrow it, and keep details one step away. Repeating the same small picture side by side makes comparison easy.

**Why it matters in HiLight:** a reader wants to know "how is this chapter for me?" before "what is this one word?".

**Do:**
- At the book end, show the book's first page twice, "Then" and "Today", each word wearing its level, so the change is seen as a difference between two pictures of the same page (small multiples).
- Let Contents show each chapter's length as the same small bar, row after row, so lengths compare at a glance.
- Put details behind a tap (the word page, "More about each").

**Don't:**
- Open a place on a wall of details.
- Add frames, rules or shading that carry no information (the hard ruled book frame was turned down for this).

**Check:** in one glance, what does the reader learn? What do they need a tap for?

**Style guide:** 2.6, part 10 (numbers and progress).

## 5. Act on the thing itself

**Where it comes from:** direct manipulation (Ben Shneiderman, 1983).

**What it says:** people act on visible objects rather than on commands described in words, and the result shows at once, in place.

**Why it matters in HiLight:** the core of the app is "tap a word to mark it". The word is the object, and its highlight is the result.

**Do:**
- Let a word wearing its highlight respond to tap and hold the same way everywhere, inside panels and lists too.
- Apply a pick-one choice in the background, at once, without leaving the menu (the joined row, part 7).
- Move on at once after a mark, without a pause (2.8).

**Don't:**
- Make the reader go to a separate screen or form to change a word they can already see.
- Add a "Save" or "Apply" step to a choice that could just happen.

**Check:** is there a step between the reader's intention and the result that could be removed?

**Style guide:** 2.8, part 7 (pick one), part 8 (words on the page).

## 6. Use the body's sense of space

**Where it comes from:** embodied and enactive interaction (Paul Dourish, *Where the Action Is*; Lakoff and Johnson's image schemas; Varela, Thompson and Rosch, *The Embodied Mind*).

**What it says:** meaning grows out of how the body lives in space. Simple patterns such as near and far, inside and outside (container), a path with steps, and centre versus edge are understood without being explained.

**Why it matters in HiLight:** a reader holds a phone in one hand. Reach, position and order on screen carry meaning before any word does.

**Do:**
- Put often-used controls in the bottom thumb zone on a phone, and keep pointer travel short on a laptop (2.2).
- Show steps as a path: the practice steps as a numbered 2×2 grid, the practice end as stairs up to Known (grey-text round, 2B; five rounds, 27 Dec).
- Keep related things close: a result appears where its button was pressed.
- Let what is "inside" a place look inside it: sections grouped on one surface.

**Don't:**
- Put a frequent action in a top corner.
- Scatter steps of one process across different parts of the screen.

**Check:** if you describe the layout with "near", "inside", "next step" or "at the edge", does it match what the reader is meant to understand?

**Style guide:** 2.1, 2.2, part 3 (where things go).

## 7. Let readers try it instead of reading about it

**Where it comes from:** explorable explanations (Bret Victor).

**What it says:** instead of describing how something works, let people play with it and see it respond.

**Why it matters in HiLight:** settings and first-run questions are easier to answer when the reader sees the effect.

**Do:**
- Show a live sample in Settings that changes as the reader picks a text size, line spacing or theme (grey-text round, 5B).
- Draw line spacing as lines and size as a small-to-big A, so the control shows its own effect (2.11).
- On the Sort page, show a preview of the next page so the reader can feel what sorting gives them.

**Don't:**
- Explain in a paragraph what a setting will do when a sample could show it.

**Check:** is there a sentence here that a live sample could replace?

**Style guide:** 2.11, 2.12.

## 8. Guide beginners without dumbing down

**Where it comes from:** ecological interface design (Kim Vicente and Jens Rasmussen), first made for control rooms.

**What it says:** show the real limits and structure of the work directly, so experts can work from what they see, while the deeper structure is still there for problem solving.

**Why it matters in HiLight:** HiLight's readers range from first-week learners to people who already know thousands of words. The same screen has to serve both.

**Do:**
- Show the real state of things (how much of this page is new to me) so an experienced reader can act at a glance, and a beginner learns the shape of it by seeing it.
- Use a setting with a sensible default only when readers genuinely differ.
- Show tips only when the reader took the longer way (2.7).

**Don't:**
- Hide the real numbers behind encouragement ("Great job!").
- Add a beginner mode that removes structure the reader will need later.

**Check:** does an expert get what they need in one glance? Does a beginner learn something true by looking?

**Style guide:** 2.6, 2.7, part 10.

## 9. Every sentence costs attention

**Where it comes from:** cognitive load theory (John Sweller); dual coding (Allan Paivio); Otto Neurath's Isotype pictograms.

**What it says:**
- Reading an explanation uses working memory that the main task needs.
- Information held as both a picture and words is remembered better than words alone.
- Neurath showed that simple repeated pictures let anyone read numbers at a glance.

**Why it matters in HiLight:** the main task is reading a book in another language. Interface text competes with it.

**Do:**
- Pair a picture with a few words of label, not a picture alone and not words alone. Settings keep a few words beside every picture, because icons alone were misread by every reader.
- Keep small grey text to one short line of about eight words.
- Write the words that remain in full, plain sentences (2.9).
- Let HiLight or the reader be the one who acts, or leave the subject out: "Opened the book on page 3." "Could not read the book's language from the file." (Ane, 15 Dec.)

**Don't:**
- Write a paragraph of small grey text. Readers skip it (Ane, 7 Dec).
- Use a picture with no words where its meaning could be guessed wrong. In our tests only 2 of 18 simulated readers guessed Ignore from a letter over dots.
- Show half a word or half a sentence with dots. Show it in full or not at all.
- Write as if a thing had feelings or intentions. Books, files, words, dictionaries, settings and screens never say, want, wait, answer, decide or keep anything. "The book did not say its language" shipped and Ane caught it (15 Dec).

**Check:** if the reader reads none of the small text, do they still get it right? And in each sentence, is the one doing something a person or HiLight, never a thing?

**Style guide:** 2.9, 2.12.

## 10. Let readers recognise instead of remember

**Where it comes from:** recognition rather than recall (Jakob Nielsen's usability heuristics).

**What it says:** seeing an option is easier than remembering it or decoding a description of it.

**Why it matters in HiLight:** a reader should not need to remember which colour means which level, or where a feature lives.

**Do:**
- Show levels as "Aa" samples wearing their own mark, not as names.
- Write keyboard keys next to their buttons on a laptop.
- Use the word other reading and language apps use, so the reader recognises it (2.9).

**Don't:**
- Rely on a gesture or a hidden menu that the reader must remember exists.
- Coin a label the reader has to learn.

**Check:** could a reader who left the app for a month find this again without help?

**Style guide:** 2.9, 2.11, part 11 (laptop).

## 11. When slower is better

Most of the principles above aim at instant reading. That is wrong in a few places, because learning sometimes needs effort. Research on "desirable difficulties" (Robert and Elizabeth Bjork) shows that trying to recall something before seeing it helps memory more than seeing it straight away.

**Do:**
- In practice, make the reader try to recall the definition before showing it.
- Keep the moment of choosing a level a real choice: phrases are saved only when the reader picks a level, not when they close the panel.

**Don't:**
- Show the answer on a practice card at the same moment as the question to make it "faster".

**Check:** is this a moment where the reader should think? If so, does the design give them room to, without making the interface itself slow (2.8 still holds: no lag)?

## 12. Group with space

**Where it comes from:** the Gestalt laws of grouping (Max Wertheimer, 1923): things that are near each other are seen as one group (proximity), and things inside one shared area are seen as one group (common region, Stephen Palmer, 1992). Whitespace in typography and layout design (Jan Tschichold; the iOS and Material layout guides).

**What it says:**
- The eye groups by distance before it reads anything. A layout that uses space well needs few lines and boxes to show what belongs together.
- Space only groups if the gaps differ clearly: the gap between groups has to be visibly bigger than the gap inside a group, about twice as big or more.
- When every gap is the same, the screen reads as one long list, and the reader has to work out the groups by reading.

**Why it matters in HiLight:** a place such as Vocabulary or Settings has several kinds of things on it (tools, a summary, the list itself). If they sit at even distances, the reader cannot see where the tools end and the content begins.

**Do:**
- Use the spacing steps (style guide part 4, "Spacing"): 8 px between buttons and between rows of one group, 16 px between groups and at a panel's edges, 4 px inside one thing, 24 px between a long page's sections.
- Put a group on one rounded card when space alone is not enough (common region), as Settings and the start page do (style guide part 4).
- Let content start where the eye expects it: the first word of a list or the first line of a page should not be pushed below the middle of the screen by tools.

**Don't:**
- Add a line or a box to separate things that more space would separate.
- Stack two rows of the same shape for different jobs (two joined rows on top of each other read as one control).

**Check:** blur the screen (or squint). Do the blobs you see match the groups the reader should see?

**Style guide:** part 4 (surfaces and frames), rows and grouped sections in part 7.

## 13. One thing leads

**Where it comes from:** visual hierarchy and the focal point in graphic design; Anne Treisman's work on what the eye picks out before reading (preattentive features, see principle 3); "one primary action per screen" in the iOS and Material guides.

**What it says:**
- Every screen has a reason to exist. The thing that serves that reason should be the first thing the eye lands on, and the main action should be the one strongest button.
- Strong colour, a filled block, size and weight all pull the eye. Each extra thing that pulls the eye competes with the one that should lead.
- When several things pull equally, the reader has to decide where to look, which is work taken from the task.

**Why it matters in HiLight:** the book leads (style guide part 1). On every other screen, one thing should lead in the same way: the word on the word panel, the card on a practice step, the list on Vocabulary.

**Do:**
- Decide what leads before drawing, and name it in the brief.
- Keep one main button per screen (style guide part 3). Other actions are soft buttons or rows.
- Give level colours to words only, so a filled colour block draws the eye to a word, not to a control.

**Don't:**
- Give a summary, a tip and a list equal weight on the same screen.
- Add a second filled or ink element "for emphasis". Emphasis is relative: the more things are emphasised, the less any of them is.

**Check:** look at the screen for one second and look away. What did you see first? Is that what the screen is for?

**Style guide:** 2.5, 2.12, part 3 (one main button per screen).

## 14. Few choices at a time, in small groups

**Where it comes from:** the Hick-Hyman law (William Hick, 1952; Ray Hyman, 1953): the time to choose grows with the number of options. Chunking and the limits of working memory (George Miller, 1956; Nelson Cowan, 2001, who puts the limit at about four items). Progressive disclosure (John Carroll's minimal manual; Jakob Nielsen): show the common choices first and the rest one step away.

**What it says:**
- Every option on screen is weighed, even ones the reader never uses. More options at once means a slower, more tiring choice.
- People handle about four things at a time. A long set of options is easier when it is broken into small, named groups.
- Choices used rarely can wait behind a button or a menu, so long as the reader can still see that the button is there (principle 10).

**Why it matters in HiLight:** the reader's working memory is busy with the language (principle 1). Choosing how to sort a list should not compete with it.

**Do:**
- Show the choices most readers use most of the time; put the rest one step away, in a menu or behind a button that says what it holds.
- Break long sets into groups of about three to five, with a short heading or a gap between them (principle 12).
- Order options by how often they are used, the most used nearest the thumb or pointer.

**Don't:**
- Put every way to sort, filter and act on a list above the list, all at once.
- Hide a choice that most readers need on every visit. Progressive disclosure is for the rare ones only.

**Check:** count the separate things the reader could press or choose on this screen before they reach its content. Could some wait a step?

**Style guide:** part 7 (controls), part 3 (where things go).

## 15. Cut visual noise

**Where it comes from:** Edward Tufte's data-ink ratio and his warning against "chartjunk"; Ruth Rosenholtz's work on measuring visual clutter (2007), which found that a screen feels cluttered when it holds many different colours, sizes, edges and orientations in a small area.

**What it says:**
- Every mark on the screen either carries information or adds noise. Noise makes the useful marks harder to find.
- Clutter is not only "too many things". It is also too many *different* things: many text sizes, weights, colours, corner shapes and lines in one view.
- A screen feels tidy when its parts repeat the same few sizes, colours and shapes, so the differences that remain stand out and mean something.

**Why it matters in HiLight:** the level colours are the app's most important visual signal (principle 3). Every extra colour, border or style on screen makes them harder to read at a glance.

**Do:**
- Use the shared parts and the type and spacing tokens, so a screen repeats a few styles instead of inventing new ones (style guide 2.4).
- Remove a line, box, shade or icon when the screen reads the same without it.
- Keep grey helper lines short (principle 9), and use them only where they change what the reader does.

**Don't:**
- Add a border, a background or a divider by habit.
- Mix several text sizes in one group. Two sizes (a label and a value) are usually enough.

**Check:** remove one decoration at a time in your head. If nothing is lost, leave it out.

**Style guide:** 2.4, 2.11 (designed details stay: a detail that shows care is not noise), part 4.

## 16. Motion shows what changed

**Where it comes from:**
- Research on animation in interfaces: Chang and Ungar (1993) on what cartoon animation teaches interfaces; Heer and Robertson (2007) on animated transitions, which help people keep track of what changed when the motion is short and simple.
- Tversky, Morrison and Bétrancourt (2002), *Animation: can it facilitate?*: animation helps only when it shows a change people could not follow otherwise, and is slow and simple enough to be seen. Otherwise a still picture does as well.
- Response times (Card, Moran and Newell; Jakob Nielsen's 0.1 s limit): an answer within about a tenth of a second feels like the reader's own action.
- Apple's Human Interface Guidelines (Motion) and Google's Material Design (easing and duration): motion is brief, has a purpose, uses a few shared speeds and curves, leaves a little faster than it arrives, and can be turned off.

**What it says:**
- Motion is a picture of a change. It answers three questions: where did this come from, where did it go, and did my touch land?
- Motion that answers none of them costs attention and time and gives nothing back.
- The answer to a touch must come within a tenth of a second, or the reader feels the app lagging behind their finger.

**Why it matters in HiLight:** the reader's eyes belong on the book. A place that rises from the bottom and sinks back there tells the reader, without words, that it is still there below the page. A press they can see tells them the app heard them, so they do not tap twice. Everything longer or busier than that pulls their eyes off the text.

**Do:**
- **Show a press at once.** The tint is there the moment a finger lands, and fades away over a short moment when it lifts, as on an iPhone. Every control, by its role, not by a list (style guide 2.13).
- **Keep things in their place in space.** A thing leaves the way it came. Going deeper (a word's page from the list) and coming back use the same direction both ways.
- **Use the shared speeds and curves** (the `--dur-*` and `--ease-*` tokens). Coming in settles softly; going is a little quicker and speeds away.
- **Follow the finger.** A drag moves with it, and on letting go carries on at its speed.
- **Keep the frame still while scrolling.** Tabs and title rows keep their shape as the reader scrolls a place, so nothing moves under a thumb about to press it (motion round 11 turned down folding tab words). Keep the reader's place in a list, and let a tap on the title row take them back to the top.
- **Turn it all off for reduced motion.** Then everything is at once, not a slower fade.

**Don't:**
- Make the reader wait for motion to finish before the next press (style guide 2.8). A mark moves on at once.
- Move a control the reader just pressed (style guide 2.1). Folding tab labels never happens because of a press, only because of the reader's own scroll.
- Loop or bounce for decoration. A moving thing on the page pulls the eye away from the text every time.
- Give the same kind of change two different speeds or directions in two places.

**Check:** for each movement on the screen, say in one sentence what it tells the reader. If you can't, or if a reader would have to wait for it, take it out.

**Style guide:** 2.1, 2.8, 2.13.

## 17. Say only what is true

**Where it comes from:** research on trust in automatic aids. People who saw an aid make mistakes stopped trusting it even when it was right, unless they were told why it might be wrong ([Dzindolet 2003](https://doi.org/10.1016/S1071-5819%2803%2900038-7)). The aim is that people rely on it as much as it deserves, no more and no less ([Lee 2004](https://doi.org/10.1518/hfes.46.1.50_30392)).

**What it says:** one wrong number makes people doubt all the others, and an aid that never admits doubt is either trusted too much or not at all.

**Why it matters in HiLight:** readers keep words here that they have worked for, and most of them cannot tell whether a definition is right. One simulated reader said: "If one number is wrong, I don't believe the others."

**Do:**
- Say what each number counts, and count it the same way everywhere.
- Say what happened after a press, and offer Undo. Say what is kept when something is removed.
- Show where a definition comes from, so that the reader can check it, and say when HiLight is unsure.

**Don't:**
- Change a word's level without being asked, or remove something without saying so.
- Frighten or flatter. A backup warning on the first page worried simulated readers, "0% Known" after a story they had understood discouraged them, and "Done for today" is untrue while words are waiting.

**Check:** is everything on this screen true for a new reader, for one with thousands of words, and with no internet?

**Style guide:** 2.7, part 10. The questions to ask readers about trust are in [How to run a design session](design-sessions.md#7-ask-about-trust-mental-effort-and-colour).

---

## The clutter count

These are rules of thumb, not hard limits. They make principles 12 to 15 checkable in an audit. Count them on a phone screenshot at the default text size, as the screen opens. A screen that breaks one needs a reason written in its brief.

| What to count | Aim for | Principle |
|---|---|---|
| Things that pull the eye before reading (filled blocks, level colours on controls, the main button, big numbers), besides the content itself | 2 or fewer | 13 |
| Main (ink or filled) buttons | 1 | 13 |
| Separate choices and buttons the reader passes before the content starts | 7 or fewer | 14 |
| Options in one group, without a gap or heading | 5 or fewer | 14 |
| Where the content starts (the first list row, the first line of text, the card) | in the top half of the screen | 12, 14 |
| Gap between groups compared with the gap inside a group | about 2 times or more | 12 |
| Text sizes in one view | 4 or fewer | 15 |
| Lines of small grey text in one place | 1 (about 8 words) | 9, 15 |

The reading screen counts only the book's own frame (the title row and the bottom bar), because the page itself is the content.

Designed details that show care (style guide 2.11: drawn line spacing, the "Aa" samples, the ornament) are not noise and do not count against a screen.

---

## Names of panels and screens

Use these names in studies, stories, pages, code comments and replies to Ane, so everyone means the same part of the app. Where the app shows a name, it is that name. Don't invent other names (popup, card, sheet, entry, the word's page) for the same parts.

**Reading**

| Name | What it is |
|---|---|
| Home | The first screen with no book open: recent books, a free book to try, Vocabulary and Practice. The app and the Menu call it Home (design check, 17 Dec: this list said Start page). |
| Reading screen | A book open: the house with the reader's books at the top, the page, and the bottom bar with the book's name. |
| Bottom bar | The row under the book: pages left in the chapter and the Menu button. |
| Menu | The list of places that opens from the Menu button: Vocabulary, Practice, Sort words, Text, Word panel, Contents, Reading log, Backups, Settings, Help. |
| Word panel | What opens when you tap a word in the book. On a laptop it sits beside the word. Its tabs are Context (Test on a Learning word), Define, Forms, Note and Fix, above the level row and ‹ Close ›. |
| Low word panel | How the word panel opens on a phone: one line with the word and its definition, the level row and ‹ Close ›. It is the only word panel: the rest is on the word's page in Vocabulary. |
| Phrase panel | The word panel for a phrase you selected by sliding across words. Its tabs are Context, Words, Forms and Note. It also opens low on a phone. |
| Level row | The row of "Aa" level buttons; the chosen one is outlined. |
| Message line | The line just above a panel that says what was just done, with Undo. |
| Title page, chapter end, book end | The book pages before the first chapter, after each chapter and after the last one. |

**Places (opened from the Menu)**

| Name | What it is |
|---|---|
| Vocabulary | Your words and phrases as a list, with Words and Phrases at the top. |
| Vocabulary word page | One word's full page, opened from the Vocabulary list. Its tabs are Define (every definition, grouped by word type, with the note at the top), Context (every sentence with the word), Forms, Family and Origin. |
| Vocabulary phrase page | The same for one phrase. |
| Practice | Practising your words with cards. |
| Sort words | Going through the words you read past without marking, a few at a time. |
| Text sheet | Text size, colour scheme and line spacing, opened from Text. |
| Contents | The book's chapters. |
| Reading log | Where you read and the words you saw, one reading at a time. Its title is Reading log, as in the Menu (design check, 17 Dec: this list said History). |
| Backups | Backing up or restoring your words. |
| Settings | Choices only, in tabs. |
| Help | Help with reading, gestures and keys. |

---

## How these relate to HiLight's own rules

Many of HiLight's rules are these principles applied. When a rule is questioned, its principle explains why it exists.

| HiLight rule | Principle |
|---|---|
| Nothing moves under the finger (2.1) | 2 (see whether it worked), 6 (space) |
| Often-used controls in the thumb zone (2.2) | 6 (space) |
| If it can be pressed, it looks like a button (2.3) | 2 (signifiers) |
| A colour means one thing (2.5) | 3 (visual differences) |
| Honest numbers that don't nag (2.6) | 4 (overview), 8 (show the real state) |
| Plain, familiar words; labels set the right expectation (2.9) | 2, 10 |
| Cohesion never costs craft; controls show what they do (2.11) | 1, 7 |
| No text walls (2.12) | 1, 9 |
| The joined row means "pick one" (part 7) | 3, 5 |
| The book leads; the reading page and Vocabulary are the reference screens (part 1) | 9 (the interface stays out of the book's way), 13 |
| One look per job; shared parts (2.4) | 15 (repeat a few styles) |
| One main button per screen (part 3) | 13 |
| Inset grouped sections (part 4, part 7) | 12 (common region) |
| The low word panel; tall panels pulled up only when wanted (part 3) | 14 (progressive disclosure) |
| Motion says where a thing lives; a press shows at once (2.13) | 16 (motion shows what changed), 6 (space) |

## Further reading

- Zhang, J. and Norman, D. A. (1994). Representations in distributed cognitive tasks. *Cognitive Science*, 18(1).
- Scaife, M. and Rogers, Y. (1996). External cognition: how do graphical representations work? *International Journal of Human-Computer Studies*, 45(2).
- Hutchins, E. (1995). *Cognition in the Wild*.
- Norman, D. A. (2013). *The Design of Everyday Things*, revised edition.
- Bertin, J. (1967). *Semiology of Graphics*.
- Cleveland, W. S. and McGill, R. (1984). Graphical perception. *Journal of the American Statistical Association*, 79(387).
- Tufte, E. R. (1983). *The Visual Display of Quantitative Information*.
- Shneiderman, B. (1983). Direct manipulation. *IEEE Computer*, 16(8). And (1996) The eyes have it (the "overview first" mantra).
- Dourish, P. (2001). *Where the Action Is*.
- Lakoff, G. and Johnson, M. (1980). *Metaphors We Live By*.
- Varela, F., Thompson, E. and Rosch, E. (1991). *The Embodied Mind*.
- Victor, B. (2011). Explorable Explanations (worrydream.com).
- Vicente, K. J. and Rasmussen, J. (1992). Ecological interface design. *IEEE Transactions on Systems, Man, and Cybernetics*, 22(4).
- Neurath, O. (1936). *International Picture Language*.
- Paivio, A. (1971). *Imagery and Verbal Processes*.
- Sweller, J. (1988). Cognitive load during problem solving. *Cognitive Science*, 12(2).
- Treisman, A. and Gelade, G. (1980). A feature-integration theory of attention. *Cognitive Psychology*, 12(1).
- Nielsen, J. (1994). Ten usability heuristics.
- Bjork, E. L. and Bjork, R. A. (2011). Making things hard on yourself, but in a good way.
- Wertheimer, M. (1923). Laws of organization in perceptual forms.
- Palmer, S. E. (1992). Common region: a new principle of perceptual grouping. *Cognitive Psychology*, 24(3).
- Hick, W. E. (1952). On the rate of gain of information. *Quarterly Journal of Experimental Psychology*, 4(1). Hyman, R. (1953). Stimulus information as a determinant of reaction time. *Journal of Experimental Psychology*, 45(3).
- Miller, G. A. (1956). The magical number seven, plus or minus two. *Psychological Review*, 63(2).
- Cowan, N. (2001). The magical number 4 in short-term memory. *Behavioral and Brain Sciences*, 24(1).
- Carroll, J. M. (1990). *The Nurnberg Funnel: Designing Minimalist Instruction for Practical Computer Skill*.
- Rosenholtz, R., Li, Y. and Nakano, L. (2007). Measuring visual clutter. *Journal of Vision*, 7(2).
- Chang, B.-W. and Ungar, D. (1993). Animation: from cartoons to the user interface. *UIST '93*.
- Heer, J. and Robertson, G. (2007). Animated transitions in statistical data graphics. *IEEE Transactions on Visualization and Computer Graphics*, 13(6).
- Tversky, B., Morrison, J. B. and Bétrancourt, M. (2002). Animation: can it facilitate? *International Journal of Human-Computer Studies*, 57(4).
- Card, S. K., Moran, T. P. and Newell, A. (1983). *The Psychology of Human-Computer Interaction*. Nielsen, J. (1993). *Usability Engineering*, chapter 5 (response times).
- Apple, *Human Interface Guidelines*: Motion. Google, *Material Design 3*: Motion, easing and duration.
