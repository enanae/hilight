# Release notes

The newest release is at the top. The version is the one in `package.json`; the app shows it at the end of Help and puts it in every problem report.

A new version comes out every Friday, with the changes from that week. Urgent fixes between Fridays change only the last number, as in 2.1.1.

## HiLight 2.6.1

Released on 1 January 2027, with the changes from 1 January.

### Looking up words

- If you have downloaded the dictionary for a language, you now see its definitions at once. Before this version, you had to wait for Wiktionary at every new word, even with the dictionary downloaded.
- Words that aren't in the download still have to wait for Wiktionary, and so do many German words at the start of a sentence.
- HiLight still asks Wiktionary afterwards, because there is sometimes more on its page. You see that the next time you look up the word.

## HiLight 2.6.0

Released on 1 January 2027, with the changes from 25 December to 1 January.

### Home and the look of the app

- On Home, you now see the book you are reading first, with a few lines from the page where you stopped. Your other books are under it, and you can choose See all to get a list of them. The two large buttons are for reading on and for starting Practice.

![Before and after: Home, now with the book you are reading at the top](release-pictures/2.6.0/home.png)

- All the pages in HiLight now have the same look, with titles of the same size and the buttons in the same places. On a phone, the way back is beside Close, so there is more room for the page.
- On a phone, the menu now has two columns, with the places you use most near your thumb. You can tap or click anywhere on the bar at the bottom of the page to open it, except on the name of the book and on how much you know.

![Before and after: the menu, now in two columns at the bottom of the screen](release-pictures/2.6.0/menu.png)

### Word panel

- You can now choose what is on the word panel. Open the menu and choose Word panel, or press E on a computer. Drag a button or a definition to move it, tap or click it to change how it looks, and use Add for more, such as the word forms. If you change nothing, the word panel is the same as before.

![The word panel: word forms are added to it, and they are on the panel afterwards](release-pictures/2.6.0/word-panel.png)

### Sort

- In Sort, you now choose a level with one tap or click, and then you see the next word. Each level is saved at once, so you can stop at any time. The word you just sorted stays above the next one, and you can undo it.
- You see how many more times each word is in the book, and you can ask for another sentence with the word. In many languages, names of people and places now come last.

![Before and after: a word in Sort, now with a button for each level](release-pictures/2.6.0/sort.png)

### Practice

- When you finish a round, you now see stairs up to Known, with one step for each right answer you need before a word is Known. You see each word go up a step if you knew it, or down if you missed it.

![Before and after: the end of a round in Practice, now with words that go up the stairs to Known](release-pictures/2.6.0/practice-stairs.gif)

- You can start Practice from Vocabulary and from the end of a chapter, with the words you marked there.
- In Practice, you can now choose a list and get every word on it, even words that are Unknown or Known.
- In Practice settings, you can choose how many new words you get each day, and how many words can be waiting before you get no new ones.
- When there are no more words in Practice for today, you see Done for today and the first words for tomorrow.
- If you pick a wrong answer, you now see which word that answer belongs to. The wrong answers for a phrase are now other phrases, so the right one is harder to guess.
- On every card, you now see what to do, such as “Pick the definition”. You no longer see the names Recognise, Remember, Choose and Produce.
- The word you are asked about is now large, with the sentence under it, and stays in the same place when you see the answer. If you have no idea, you can choose I don’t know.
- If you go back to look at the last card and then close Practice, your answer on that card is now kept.
- If a word is only in a heading or a short line in your book, you now see that line on the card. Before, you were told that the book had no sentence with the word.

### Reading

- You can now paste a text, such as a message, an article or song lyrics, and read it like a book. Choose Paste a text on Home. The three texts you opened last are kept.
- At the top of the page, you now see a house with your latest books in it. Tap or click it to go to Home or to another book. The name of the book is now in the bottom corner, with the number of pages left in the chapter. Tap or click anywhere in that corner to open Contents. On a computer, Contents now opens on the same side as that corner.

![Before and after: the top of the page, now with a house and how much of each book you know](release-pictures/2.6.0/books-at-the-top.png)

- You can see how much of a book you know at the end of each chapter and under your books. Once you know 40% of a book, you also see it at the bottom of the page while you read.
- When you open a phrase you have marked, you now see the whole phrase, with the definition and more examples from the book.
- In the reading log, you can open a page where you once looked up many words and read it again with nothing marked. You can also compare how many words you looked up in each chapter of a book. You now also see how much of the book you know and how often you look words up there, instead of in Vocabulary.
- When you open Practice, Vocabulary or Settings on a phone, the page now slides in like a card on a table.
- When you scroll, the top line now gets paler and disappears before it is cut by the bar above it.
- If you drag words you have selected on an iPhone and let them go over the page, your book now stays open. Before, you saw a message that the file could not be opened, until you tapped Back.
- On a computer, you can press A and D instead of the left and right arrow keys when a word is open, in Practice and in Sort. You can also close Settings with a click on the book.
- Many of the icons are new, so that it is easier to see what each button is for.

### Words and definitions

- All the forms of a word now share one level, in every language where HiLight knows the forms. For example, *niño* and *niña* share a level in Spanish, and so do *ich* and *mich* in German. If you gave two forms of a word different levels before, the word now usually has the level you set last. For pairs such as *niño* and *niña*, both of the levels you set before this version are kept. If the level of any word was changed, you see a message about it the first time you open this version, and you can undo the change.
- A few words in Vietnamese and Chinese that were split before are now shown as one word, such as *một cách* in Vietnamese. If you marked the parts before, the whole word is Unknown until you choose a level for it.
- When you ignore a word, all the forms of the word are now ignored.
- When you select a word you have marked, you now see the level you gave it. Before, some common words, such as *свої* (own) in Ukrainian, were shown as Unknown while they were selected. The level you gave them was never lost.
- On the Family page in Vocabulary, related words are now in circles around your word. You see the words you have already read in the book first. Tap or click a word to see a definition and a sentence with it.
- The most common definition is now shown first for many more everyday words, in 22 languages.
- Many more words now have a definition in Hindi, Polish and Ukrainian, and some more in Japanese and Thai. Some names and rarer words still have none. In Hindi, you now also see the definition of a word that is spelled in another common way, such as *बुखार* for *बुख़ार* (fever).
- In languages written with the Latin alphabet, most well-known names, such as *Potter* and *Boston*, are now shown as names when they are in the middle of a sentence. Before, you could see the definition of an ordinary word with the same spelling.
- Many more phrases now have a definition in everyday words.
- About 150 more everyday phrases are now found in Turkish and Hindi, such as *nefret etmek* (to hate) in Turkish. In Chinese, Danish, Dutch, Norwegian and Swedish, some words that do not form a phrase are no longer marked as one.
- When you tap or click a word such as *bigger*, you now also see that it means more. This works in ten languages.

### Listening

- On a computer or an Android phone, you can download a clearer voice for Finnish, Polish, Portuguese, Russian, Spanish, Swedish and Ukrainian. The download is about 160 MB. If you have already downloaded a voice, you can keep it.
- On an iPhone or iPad, the voices for these languages are the same as before.
- When you tap or click Listen again, the first voice is now stopped, so you no longer hear two voices at once.

### Settings

- Settings has a new order. How words are marked, what happens when you tap or click a word, and the levels are now under Reading, and Study is now called Practice.

### Keeping your words safe

- If HiLight is closed while you add a backup, the rest of the backup is now added the next time you open HiLight.
- After a backup, you now see how many words, phrases and notes have changed since. Before, only words were counted.
- If you have HiLight open in two tabs, a change you make to settings, levels or notes in one tab is no longer lost in the other.

## HiLight 2.5.0

Released on 27 December 2026, with the changes from 24 to 26 December.

### New languages

- You can now read in Ukrainian and Indonesian, each with a free book. You can now read in 23 languages with HiLight.
- For Ukrainian, you can download a voice from HiLight, so you can listen even if there is no Ukrainian voice on your phone or computer.

### Starting to read

- If you are new to HiLight, you now start reading a free book at the first line, without having to answer questions first.
- If you have saved only a few words, you now see the names of the levels on the level buttons, such as Learning and Known. In Settings, under Study, you can choose whether the buttons show names.
- If you are new to HiLight on a laptop, you now see the definition when you click a word. If you used HiLight before, a click still changes the level. You can choose what a click does in Settings, under Reading.
- The free book in Finnish is now a collection of 21 short stories in easy, modern Finnish. Before, it was a translation from 1917.

### Definitions

- The most common definition is now shown first much more often in Arabic, Dutch, French, German, Hindi, Italian, Japanese, Korean, Norwegian, Russian, Swedish, Thai, Turkish and Vietnamese. In a check of news articles in Arabic, the first definition was right for 93 words in 100. In 2.4.0, it was right for 84.
- In English books, you now see a short definition in simple words first for about 23,000 words. English is no longer in beta.
- On cards for grammar patterns, you no longer see English words that make no sense together, such as “neither corners not filled dirt nor”.
- In Spanish, you now see “el agua”, not “la agua”, for “agua” and other feminine nouns that take “el”.
- In Thai, HiLight no longer splits common words that stand next to a name.

### Reading

- When you press Continue reading, you now go to the book you read last, in the right language. When you have finished that book, you see Open a book instead.
- If you give a grammar pattern a level, you now always see the highlight.
- On a laptop, the word panel now stays on the same side of the line when you press W to go from a word to a phrase. The page also moves less while more information is added to the panel.
- On a laptop, if you press the up or down arrow and then go to the previous word, you now go to the word just before. Before, you were taken back to the line you came from.
- If you turn a tablet or phone, or open Vocabulary beside the book, you now stay at the same place in the text.
- If you hold your phone sideways and choose a chapter in Contents, you now see the chapter at once. Before, Contents still covered the book.
- In Safari on a slow phone, the text no longer moves down while the words above it are being highlighted.
- In Safari on an iPhone, HiLight now opens your book when you come back from the Help page. Before, it could stay on “Opening the book”.
- On an iPhone, the page is no longer enlarged and cut off when you type in a small field. When you search in Vocabulary or write a note in Practice, you can now see what you type above the keyboard.
- On a computer, there is now a shortcut key for every row in the menu, and you can see the key on the row.

### Vocabulary and Practice

- When you look up a word in a book, you now see the same definition for it in Vocabulary and Practice.
- In Vocabulary, you can now also find a saved word by searching for the English definition or the pronunciation.
- If you start Practice with the Review button on Home, you now get some new words even when other words are due, unless more than 40 words are due.
- In Hindi and Thai, many more sentences from your books are now used in Practice.
- Some German nouns were saved twice, with and without a capital letter, or were shown as Unknown in Vocabulary although you had marked them. HiLight now joins the two the first time you open this version, and you can undo this.

### Keeping your words and books safe

- If a book could not be opened because of a problem with the storage in your browser, HiLight removed it from Recent books. It now stays there, so you can try again.
- If some of your words could not be read when you made a backup, HiLight now tells you that the backup is not complete.
- If you press a button twice by accident, you can no longer delete a list, a level or the reading log that way.
- If you have chosen to mark the underlined words Known when you turn the page, words are no longer marked Known when you scroll in Settings.
- The Data page in Settings now has three parts: backups, storage and privacy, and what you can undo or delete. HiLight now asks before it sets all the words in a book back to Unknown.

### Speed

- When you press a button, you now see at once that it was pressed, even when the work behind it takes a while.
- Books in Chinese, Japanese and Korean are ready to read sooner when you open them again, and a very long Korean book needs less memory.
- If your connection is slow or stops, HiLight now opens the book after a few seconds, even before everything for the language has been downloaded.
- If you lose the connection near the end of a dictionary download, you no longer have to start the download from the beginning.

## HiLight 2.4.0

Released on 25 December 2026, with the changes from 23 to 25 December.

### Arabic

- Arabic is no longer in beta. In a check of 314 words in news articles, the first definition HiLight showed was right for 84 words in 100. Before, it was right for 77. Help with expressions and grammar in Arabic is still in beta.
- When several Arabic words are spelled the same, HiLight now shows the most common one first more often. For example, the first definition shown for “دورا” is now “a role”. Before, it was a rare verb.
- Common definitions of Arabic words are now listed before rare ones more often.
- Definitions were added for about 200 Arabic words that had none.
- If an Arabic verb form can mean both “I” and “she”, HiLight now names both. Before, you saw only one of them, and it could be the wrong one.

### Other languages

- Some definitions that were missing are now shown, such as those for “mer” in Norwegian, “enemmän” in Finnish and “benim” in Turkish.

### Speed

- In very long Chinese chapters, you can now see your highlights within seconds of going to a new chapter. Before, this could take minutes.
- In most languages, there is a much shorter pause when you go on to a long chapter.
- If you open a second Chinese or Japanese book without closing HiLight, you can scroll and tap sooner.
- The first time you open each book in this version, HiLight reads through it once more. After later updates, HiLight will do this only if words are recognised in a new way.

### Reading

- If you opened Recent books just after opening a book, the text could move by a few lines, so the next time you came back to the wrong place. This is fixed.
- In Safari on an iPad or in a small window on a Mac, the ends of the lines were hidden when you opened Vocabulary, Practice, Contents or Settings beside the book. You can now read the whole line.

### Keeping your words safe

- On a laptop, if you opened a word in Vocabulary from the text while you were sorting words, the levels you had just chosen in Sort were not saved, and starting a new sort lost them. They are now saved as soon as you leave Sort.

## HiLight 2.3.0

Released on 23 December 2026, with the changes from 22 to 23 December.

### Speed

- Next word and Previous word are faster if you have saved many words, most of all in long books.
- In long Chinese and Japanese books, you can now go to another chapter with a shorter wait.
- A long book is ready for use sooner the first time you open it, most of all in Vietnamese and Thai.
- In long books, Sort is quicker to open, and the next card is shown sooner.
- After this version, updates will be much smaller to download.

### Reading

- On a laptop, when you open Recent books at the top of the page, Vocabulary and Contents now move down with the page. Before, the top of them was covered.

### Languages

- HiLight now recognises more verbs that are split in two in German, Dutch, Swedish, Norwegian and Danish, such as “aussehen” in “Sie sah müde und traurig aus”. Because of this, a few words you marked before may be underlined as Unknown again, until you choose a level for the whole verb.

### Keeping your words safe

- HiLight uses less memory in long Chinese books, so Safari is less likely to close the page while you read.
- If HiLight closes unexpectedly while you read in Korean, Japanese or Chinese, the words you marked are still highlighted when you open it again.
- If HiLight closes before a long Korean or Japanese book has been fully prepared, it now goes on from where it got to, instead of starting again.
- If you move your words to a new phone or computer with a backup, you now see the same level on each word there as before.

## HiLight 2.2.0

Released on 22 December 2026, with the changes from 18 to 22 December.

### Speed

- Next word and Previous word are faster, most of all in long chapters.
- Tapping a word, choosing a level and closing the word panel are faster in long chapters.
- When you open a long book again, the page is ready for use sooner, because the whole book is no longer read through each time.
- Vocabulary is quicker to open if you have saved many words, and the next card in Sort is shown sooner.
- The first download is about half the size, because files for languages you do not read are left out.
- Very long chapters, and books saved as one long text, can now be opened without the page freezing.

### Reading

- Next word and Previous word now take you to unknown and highlighted words, and to each word inside a phrase. Press M, or change it in Settings, to go to every word.
- On a laptop, double-clicking a word now changes the level once, not twice.
- After an update, you see all the changes together on one card, instead of several messages on top of each other. Messages you did not ask for are shown only after you stop tapping or typing.
- If there is no useful list of chapters in a book, HiLight now makes one from the contents page in the book.
- If you correct the language of a book, you can choose to move the words you marked in it to the right language.
- On iPhone and iPad, HiLight now uses the smaller Japanese language pack, because the larger one needs more memory than Safari allows.

### Languages

- In Chinese, Thai and Vietnamese, you can now see which nouns each measure word (classifier) is used with.
- Definitions were added for about 1,000 common Danish words.
- In Chinese, the level you give a word now counts for both the Traditional and the Simplified spelling, except where the two spellings are different words.
- Explanations of Chinese grammar are now more accurate, with pinyin above every character.

### Keeping your words safe

- You now always see the level you gave a word. Before, marking one word could change the level shown on another, or a level could be moved to another word when you opened HiLight again. Levels that were moved by mistake are put back, and you can undo this.
- When you change between the two Japanese language packs, HiLight now keeps the levels you gave Japanese words in most cases.
- HiLight uses less memory on iPhone, so Safari is less likely to close the page while you read. If that still happens, HiLight opens again without the language pack and the built-in voices, and you can turn them back on with one button.
- You can now restore a backup with a very large number of words without the page freezing.

### Other

- Buttons, panels, lists and messages now have one look all through the app.

## HiLight 2.1.0

Released on 18 December 2026, with the changes from 15 to 18 December.

### Grammar and phrases

- Common grammar patterns, such as "tener que" with a verb, are now marked in your book in most languages, from beginner to advanced level. When you tap one, you see what it means, with the words that belong to it highlighted in the sentence, and you can save it like a word.
- Many more set phrases, and verbs that go with a preposition, are now marked in most languages.
- You can now test yourself on a saved grammar pattern in Practice, in a new sentence from your book.
- In Practice, you are no longer offered two answers that could both be right.
- In the word panel, you can see what the ending on a verb means, such as past tense or a question.

### Reading

- If your device has no built-in text-to-speech, words can still be read aloud, with voices that come with HiLight (Piper, and Supertonic for Arabic, Hindi, Italian, Japanese and Korean). Supertonic is not used on iPhone and iPad, and there is no voice yet for Chinese or Thai.
- In Settings, you can choose to have each word read aloud when you open it.
- When you open a book, you see one loading page, then the finished page, without the text jumping about.
- With the phone held sideways, the buttons in Practice, Sort and on the page for a word are shown in a column at the side.
- With large text or on a small screen, buttons are moved onto a second line instead of being cut off.
- Lists and panels now have a thin line at the top and bottom, instead of fading out.
- On a laptop, you can reach most screens and actions with a keyboard shortcut, and in right-to-left books, panels are shown on the left.
- When the app is updated, only the parts that changed are downloaded, so updates are quicker.

### Languages

- German verbs are now found in any word order, long Finnish words are split into parts, and 3,130 definitions were added for Norwegian.
- Arabic words that are spelled the same but have different vowels are now told apart, and tables of forms were added for Arabic verbs.
- Chinese verb endings (了, 着, 过) are now shown in the row of endings for the verb, and in Japanese, furigana are now shown only over kanji, not over kana.

### Keeping your words safe

- If HiLight cannot start, you see a screen where you can try again or save your words to a file.
- A copy of your words is kept before each update, and you can find it in Backups. If HiLight is open in other tabs during an update, you are asked to reload them.
- In Safari, your changes are saved again after Safari has cleared stored data and you no longer see the error “Something went wrong”.
- On a phone, when you share a backup, only the file is sent, with no extra text.
- You can download a dictionary for a language in Settings, to look words up offline.

### Other

- The wording all through the app was made plainer, and in every error message you are now told what happened and what you can do next.
- A Languages page was added to the website, where you can see what works in each language.

## HiLight 2.0.0

The first public release. HiLight is a free reader for books in the language you are learning. You use it in the browser, with no account, and your books and words are kept on your device.

### Reading

- Open your own books (EPUB, PDF, Kindle, text files or subtitles), or start with a free book in your language.
- Unknown words are underlined and the words you are learning are highlighted, so you can see what you know.
- Tap a word for its definition from Wiktionary, and mark how well you know it. Slide your finger along a line to select a phrase, which you can save like a word.
- Translate the whole sentence. Where the browser allows it, the translation is done on your device.
- Hear a word or phrase read aloud.
- Light, sepia and dark colours, text size and line spacing. Japanese and Chinese books can be read in vertical lines.
- Your place in each book is kept, through reloads, updates and turning the phone.

### Your words

- One list of all the words and phrases you have saved, from every book, for each language.
- On the page for each word, you see the definitions, the forms, related words and where the word comes from, for the languages where those are known.
- Before you start a book, go through the most common words in it and mark the ones you already know.
- Test yourself on your saved words with flashcards. You see each word again after 1, 3, 7, 16 and 35 days.
- In a reading log, you can see the new words you saw each time you read.
- Choose up to six levels, and name and colour each one.

### Languages

- 21 languages. Japanese, Korean and Chinese text is split into words automatically, with readings for Japanese and pinyin or Zhuyin for Chinese.

### Keeping your words safe

- Save a backup file, and open it on another device. Your words, phrases, notes, practice, places in each book and settings are saved in a backup, and your books can be too.
- You are reminded to back up, and offered a way to add HiLight to the Home Screen, where your words are kept longer in Safari.
- Once opened, HiLight can be used offline, and it can be installed as an app on a phone or computer.

### Privacy

- No account, no cookies and no ads. Words from your book are sent to Wiktionary to look up definitions, and each day you open the app is counted once, which you can turn off. On the [Privacy page](https://enanae.github.io/hilight/privacy/) you can see everything that is sent from your device.
