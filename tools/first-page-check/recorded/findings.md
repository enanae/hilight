# First-page check: what the recorded panels show

Recorded at HiLight commit 6da2892 with live Wiktionary answers. Each number is the word's `n`
in `<lang>.json`. "Context" is the first line of the Context tab, which is the sense a reader sees
first.

The recording browser had no sentence translation ready. So no panel could choose the sense that
fits the translation, and every word shows the dictionary's first sense. Problems marked
"(fallback)" can come from this. Problems in the lookup itself, an empty entry or a broken text
do not depend on the translation.

## German (230 words, 22 phrases)

### Wrong word or wrong sense shown first

- A capital letter at the start of a sentence sends the lookup to a noun, a name or a music note:
  Auch (51) is a surname, Bis (94) is B-sharp, Es (75) is E-flat and its Forms say "plural of E",
  Aber (152) is "an objection", Bitte (150) is "request" in "Bitte vergib", Was (97) has the Forms
  line "clipping of etwas".
- A plural noun is read as a verb form: Vögel (33) is "to catch birds" (vögeln, with its vulgar
  senses), Feuer (61) is "to fire", Flammen (188) is "to flame", Haar (196) is "to moult",
  Nähe (207) is "to sew". The Forms tab names the verb as the dictionary form in each case.
- (fallback) will (24) and wollen (29) show "wool; woolen" first. The verb "to want" is second.
- (fallback) sind, ist, war, waren, hat, haben, habe, hast (13, 69, 76, 230, 54, 113, 147, 155) show the
  auxiliary sense first ("forms the present perfect ..."), not "to be" or "to have".
- (fallback) dem, das, des, der (60, 72, 201, 206) all show "nominative masculine singular definite article".
- mir (18) and mich (169) show "I". The Forms of mir add "alternative form of wir (we)", and the
  phrase panels give "mir: ich: we" (phrases "lese mir selbst vor" and "Tut mir leid").
- Mein (15) has the Forms line "genitive of ich" first, not the possessive.
- Ein, eine, einen, Eines (22, 211, 124, 114) show "Numeral one" first. In the phrase
  "machte einen Spaziergang" the Words tab gives "einen: ein: to unite".
- (fallback) In these sentences the first sense does not fit: mal (63) "times (multiplication)" in "Guck mal",
  los (139) "loose", mehr (91) "something more" in "nicht mehr", leid (146) "distressing",
  Fische (46) "Pisces", drauf (170) "after".
- Forms with an odd first line: Stufe (4) "clipping of Jahrgangsstufe", Sieben (40) "dative plural
  of Sieb" (Context is correct: seven), in (205) "contraction of in + den".

### No answer or a broken answer

- Hases (136) has no definition, and Forms says "Hases is the dictionary form". Hase works (117).
- Flußpferde (110) and Flußpferdes (190) have no entry. The parts panel shows "Fluß + Pferde" with
  a definition for Fluß only. Flußpferd (121) works.
- bleibt (203) shows "he/she/it/one) stays/remains" with an open bracket missing, and Forms does
  not link bleiben.
- ihren, ihre, den (218, 225, 221) have no dictionary-form link in Forms.
- die (187) shows "The dictionary took too long to answer" during the recording. The run still
  reports 0 answers missing.
- verbrennen (191): the panel did not open, so nothing is recorded for it.

### Wording and display

- The first sense in Define ends in "here" with no space ("sisterhere"). This is the Here label.
  It marks the sense the panel chose. The recorded text joins them.
- Nouns get "Schwester is a form of Schwester." The same capital form is named as its own form.
- A capitalised first word gets "Ich is the dictionary form." and "Fünf is the dictionary form."

### Phrases

- "Angst vor" was not found on the page.
- 15 of 21 phrases show "Downloading German to English translation: 0%" in Context. The download
  did not move during the recording, so these phrases show no translation.
- "Tut mir leid": the Forms tab lists "tut es nicht leid" and "Strafe". Strafe is not a form of
  the phrase.
- The Words tab of each phrase repeats the first-sense problems above (bis: B-sharp, los: loose,
  Nähe: to sew).

## Japanese (250 printed forms, 230 keys, 21 phrases)

All words come from the first chapter of 羅生門. The `sentence` field in ja.json is the first 200
characters of the paragraph, because the check reads the paragraph. It is not the sentence the
app uses.

### Split in the wrong place

- 或日 is two words: 或 and 日. 日 shows "Sunday" (short for 日曜日).
- 引取り手 is three words: 引 ("the preface to a book"), 取り (panel did not open) and 手 ("a hand").
- 揉烏帽子 gives 揉 alone ("to rub").
- A number with a counter stays one word with no entry: 二三人, 二三年, 四五日, 何羽, 一羽, 七段.

### No entry

- 暮方 (7), 丹塗 (31), 洛中 (72), 旧記 (77), 仏具 (80), しまいに (117), 日の目 (129),
  洗いざらし (196), 衰微 (234).
- Verb forms with a dictionary form Wiktionary does not have: 打砕いて (打砕く, Wiktionary has
  打ち砕く), 飛びまわっている (飛びまわる), ふりこめられた (ふりこめる). 崩れかかった shows only
  its parts.
- The panel did not open for 12 words: 円柱, 京都, そこで, 取り, 足ぶみ, たくさん, あかく, 見える,
  据えて, ふる, ふだん, していた (34, 61, 71, 119, 136, 143, 160, 192, 200, 207, 218, 235).

### Wrong dictionary form or wrong Forms line

- である, な, でない, なら (9, 53, 76, 219) go to だ, and Forms says "voiced form of た (-ta, past
  ...)".
- なる, なってしまった, ならず, ならない (131, 138, 233, 241) have the Forms line "adnominal of
  なり (nari)", a classical form.
- ない, なく, なかった, なくて (121, 148, 108, 245) show the suffix that makes -i adjectives, not
  the negative.
- 少なからず (250) goes to 少ない "few". The word means "not a little", so the panel says the
  opposite.
- つい (84) goes to つく but shows "spore stem of the common horsetail" (土筆). In the text it is
  付い(たり), "stuck to".
- つみ (93) shows "large ship" (舶). The text has 積み (to pile).
- まいた (163) shows "A mumbling sound" with the Forms line "nominalization of む". The text has
  撒いた (scattered).
- せい (176) shows "to do" (an imperative of する). The text has 所為 ("because of").
- とうとう (116) shows "torrential" (滔滔), not 到頭 "at last".
- まわり (153) goes to 回 "time, occasion", not 周り "surroundings".
- Odd first Forms lines: と (58) "short for と金", a shogi piece; た (92) "contraction of とは";
  に (21) "forms of にる"; 何処 (142) "short for どころ"; よう (164) "alternative form of よく";
  草 (185) "it's hilarious"; 日 (5) "short for 日曜日".
- A word named as a form of itself: 者 (107), 所 (226), 余波 (240).

### Sense shown first (fallback)

- その (82) "uh, umm, er"; 唯 (179) "a female given name"; 所 (226) "forms passive
  participles"; 路 (90) "attaches to place names"; など (102) "how, in what way"; もの (54)
  "because"; 筈 (225) "notch of an arrow"; 外 (25) has "toilet" second.

### Broken text

- An open bracket is lost, as in German bleibt: 売っていた (97) "to sell | something) (to agree
  to transfer goods", 書いた (211) "words, figures) on the surface of (something".
- 見える (130, 166, 178) has senses that start with ": be able to see".

### Phrases

- All 18 phrase panels show "Downloading Japanese to English translation: 0%".
- 二三人, 日の目, 捨てて行く open a word panel, not a phrase panel.
- Choosing 足ぶみをしない opens the phrase "しない事になってしまったのである".
- 一通りでない, 元より and 何処からか list only their first word in the Words tab.

## Arabic (233 printed forms, 230 keys, 21 phrases)

All panels opened. Words come from chapters 0 to 5.

### No entry: 50 of 230 words

A word with a prefix (و, ل, ب, س), a possessive ending (ي, ه, ها) or a dual or plural ending gets
no entry. Examples: سَأقْرَأُ, أُخْتِي, وَجَدَّتِي, لِنَفْسِي, لِشُرْبِ, زَرَافَتَانِ, ذَاهِبُونَ,
سَمَكَاتٍ, بِبُطْءٍ, صَدِيقِي, كَلاَمَهَا, لِأَنَّهَا, شَعْرهَا. Some plain words also get none:
يُرِيدُ (Forms names أَرَادَ, but Context is empty), تِمْسَاحٌ, التِّمْسَاحُ, سَعِيدًا, أُخْرَى,
ثَمَانِي, تَشُدُّ. The Forms tab of most of these says "is the dictionary form".

### Wrong dictionary form

The lookup takes the letters without the vowel marks and picks another word with the same letters.

- An offensive word: أَنَّكِ ("that you") goes to نَاكَ and shows "to fuck" (168).
- مِنِّي ("from me") shows "conceptive fluid" (209).
- فَرَس ("horse": فَرَسُ, أَفْرَاسُ, اَلْفَرَسُ, فَرَسِ, فَرَسَ) shows "to maul, to tear up" (126, 137, 149,
  161, 165). The phrase فَرَسُ نَهْرٍ ("hippo") gives "to maul" + "river".
- شَعْر ("hair": شَعْراً, شَعْرِ) shows "to know" (128, 218). شَعْري ("my hair") shows "poetic" (233).
- اَلثَّمَنَ ("the price") shows "to kiss" (189).
- تَمْلِكُ ("you own") shows "angel" (125). قَدَمِي ("my foot") shows "to precede" (171).
  بِطَريقِ ("on the way") shows "patrician" (154). دُسْتِ ("you stepped") shows "boiler" (169).
  أُجِيبُ ("I answer") shows "opening in a garment" (120). أُصَفِّقُ ("I clap") shows "to
  transfuse" (117). تُعْطِينَا ("gives us") shows "to ask for a thing" (75). تُمَكِّنُنَا ("lets
  us") shows "to mechanize" (71). يَسْبَحْنَ ("they swim") shows "praise" (49). الأَخْضَرِ ("the
  green") shows "a male given name" (146). الأَسَدِ ("the lion") shows "Leo" (61).
- بَعْدَ ("after") shows "to be distant" (102, 210). لَمْ (negative) shows "to gather" (99).
  لِمَنْ ("for whom") goes to لَامَ "to blame" in Forms (6).
- Small words get a verb in Forms although Context is right: فِي "imperative of وَفَى" (50, 140),
  هُوَ "imperative of هَوَّى" (53), هِيَ (115), أَنَا "past of آنَ" (113, 176), أَنْتَ (122),
  مَعَ "imperative of مَاعَ" (64), كُلّ "imperative of كَالَ" (227, 232), عَلَى "feminine
  plural of أَعْلَى" (156, 170). وَأَرْبَعَةُ has "plural of رَبِيع" (30). وَتِسْعُ has سَعَى (47).
- The Forms list joins many unrelated forms to the dictionary form, such as المستوى (4) and
  لام (6).

### Phrases

- All 15 phrase panels show "Downloading Arabic to English translation: 0%".
- 6 phrases were not reached: طَهْيِ الطَّعَامِ, يَبْحَثُ عَنِ الطَّعَامِ, فِي أَحَدِ اَلْأَيَّامِ,
  حَافَةِ النَّهْرِ, خَنَازِيرَ بَرِّيَّةٍ, أَحْمِرَةٍ وَحْشِيَّةٍ.
