Licences of what HiLight is built from

HiLight's own code is under the GNU Affero General Public License, version 3 only (the file LICENSE in its
repository, https://github.com/enanae/hilight). Versions published before 14 December 2026 were released under the MIT licence.
Everything listed here was made by others and keeps its own licence. Each entry names what HiLight uses it for,
where it is in the site, its licence, and where the licence's text and notices are.

Code libraries in the app
  preact, @preact/signals, dompurify, fflate, idb, and the language packs' code kiwi-nlp, lindera-wasm-ipadic-web and lindera-wasm-cc-cedict-web:
  their licences and copyright notices are in packages.md (written when the app is built).
  pdfjs-dist (Mozilla's pdf.js, Apache License 2.0, https://github.com/mozilla/pdf.js): reads the text of a PDF the
  reader opens, on the device; with its worker file, in assets/. Licence text: Apache-2.0.txt.
  Adobe's character maps for Chinese, Japanese and Korean PDFs (BSD 3-Clause), shipped with pdfjs-dist, in assets/
  (the .bcmap files). Licence: adobe-cmaps.txt.
  foliate-js (John Factotum, MIT, https://github.com/johnfactotum/foliate-js): its MOBI reader opens Kindle books
  without a lock, on the device. Licence and notice in packages.md.
  sudachi-wasm333 (the Japanese language pack's code, Apache License 2.0, https://github.com/WorksApplications/sudachi.rs):
  in public/sudachi/, licence text in Apache-2.0.txt.

Language packs
  Korean: Kiwi and its model (Minchul Lee and the Kiwi contributors, Apache License 2.0), in kiwi/.
    Licence text: Apache-2.0.txt. Kiwi's NOTICE: kiwi.txt.
  Japanese: SudachiDict core (Works Applications, Apache License 2.0; includes parts of UniDic, BSD licence), in sudachi/.
    Licence text: Apache-2.0.txt. SudachiDict's legal notice with the UniDic licence: sudachidict.txt.
  Japanese, simpler: IPADIC (Nara Institute of Science and Technology), inside lindera-wasm-ipadic-web.
    Its licence and copyright notice: ipadic.txt. lindera's own licence (MIT): lindera.txt.
  Chinese: CC-CEDICT (MDBG, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/), inside
    lindera-wasm-cc-cedict-web, and in words/zh-entries.txt.gz (see words/NOTICE.txt).

Word lists, word forms and word families
  forms/: Wiktionary (CC BY-SA 4.0), Norsk ordbank (CC BY 4.0), COR (Dansk Sprognævn, CC0 1.0) and the Universal
    Dependencies treebanks (CC BY 4.0 and CC BY-SA 4.0). Details and changes: forms/NOTICE.txt, which also covers the lists built into the app's code.
  families/: Wiktionary (CC BY-SA 4.0) and Bokmålsordboka (CC BY 4.0). Details: families/NOTICE.txt.
  dictionaries/: Wiktionary (CC BY-SA 4.0), the dictionaries a reader can download to look words up offline,
    and Simple English Wiktionary (CC BY-SA 4.0), the definitions of English words in simple words.
    Details and changes: dictionaries/NOTICE.txt.
  words/: PyThaiNLP (CC0 1.0), jieba (MIT, full text in jieba.txt) and CC-CEDICT (CC BY-SA 4.0). Details: words/NOTICE.txt.
  Korean definitions built into the app's code: the Korean Learners' Dictionary (한국어기초사전, National Institute of
    Korean Language, CC BY-SA 2.0 KR) and Kengdic (Joe Speigle and contributors, https://github.com/garfieldnate/kengdic,
    Mozilla Public License 2.0; licence text: translation-engine/LICENSE). Kengdic's rows are in the file
    src/dictionary/glosses/glosses-ko-kengdic.txt of HiLight's repository, cleaned as tools/build-korean-kengdic-glosses.mjs says.
  Danish definitions built into the app's code: DanNet (Centre for Language Technology, University of Copenhagen, and
    The Society for Danish Language and Literature, CC BY-SA 4.0) with English words from the Open English Wordnet
    (CC BY 4.0). Details: forms/NOTICE.txt.

Translation
  translation-engine/: the Bergamot translation engine by Mozilla (Mozilla Public License 2.0).
    Licence text and sources: translation-engine/LICENSE and translation-engine/NOTICE.
  The translation models, downloaded from https://enanae.github.io/hilight-translation-models/: Firefox Translations
    models by Mozilla (Mozilla Public License 2.0), with the licence text in that repository's LICENSE file
    (https://github.com/enanae/hilight-translation-models).

Voices for reading aloud
  The engine: onnxruntime-web (ONNX Runtime, Microsoft, MIT, https://github.com/microsoft/onnxruntime), in assets/
    (ort-wasm-simd-threaded), and @diffusionstudio/piper-wasm (MIT, https://github.com/diffusionstudio/piper-wasm),
    which holds espeak-ng (GNU General Public License 3.0 or later, https://github.com/espeak-ng/espeak-ng) and its
    language data, in assets/ (piper_phonemize). Their licences and notices are in packages.md.
  The voices, downloaded from HiLight's voice sites only when a reader asks for one, each with its licence beside it
    (the file MODEL_CARD or LICENSE in the voice's folder):
    Piper voices (Rhasspy, https://github.com/rhasspy/piper), as packed by sherpa-onnx (k2-fsa, Apache License 2.0):
      Danish, Dutch, German, Norwegian, Polish, Portuguese, Russian, Spanish, Swedish and Turkish voices
      under CC0 1.0; the English (alba), French (siwis) and Vietnamese (vais1000) voices under CC BY 4.0; the
      Ukrainian voice (lada) under the Apache License 2.0, from recordings by Yehor Smoliakov's Ukrainian speech
      project (https://github.com/egorsmkv/ukrainian-tts-datasets).
    The list of stressed vowels in Ukrainian words, used with the Ukrainian voice, from Wiktionary through
      kaikki.org: CC BY-SA 4.0.
    Supertonic 3 (Supertone Inc., https://github.com/supertone-inc/supertonic), for Arabic, Finnish, Hindi, Italian,
      Japanese, Korean, Polish, Portuguese, Russian, Spanish, Swedish and Ukrainian: the model under the OpenRAIL-M licence, with its use restrictions, the code under MIT.

Fonts
  Literata, Eczar, Noto Sans Thai Looped, Noto Serif KR, SC and TC, Scheherazade New and Zen Old Mincho
  (SIL Open Font License 1.1): copyright lines and the licence text in fonts.txt. They come from the packages
  @fontsource-variable/literata, @fontsource/eczar, @fontsource/noto-sans-thai-looped, @fontsource/noto-serif-kr,
  @fontsource/noto-serif-sc, @fontsource/noto-serif-tc, @fontsource/scheherazade-new and @fontsource/zen-old-mincho.

Starter books
  starters/: stories from Global Storybooks, African Storybook and Let's Read (CC BY 3.0 and CC BY 4.0), and the
  Finnish stories Opiskelijan hetkiä 1 and 2 by VIERKO 2 (CC BY-SA 4.0, and so is the Finnish book made from them). Each book
  credits its sources on its last page. Details: starters/SOURCES.md.

Sounds
  Recordings from Freesound in the public domain (CC0 1.0), credited by name in Help, Sources and licences.
