# Test files for e2e/file-types.e2e.mjs

Every file here was written for HiLight's tests; none is copied from a book or a film.

- `la-casa-del-rio.txt`: UTF-8 with a byte-order mark, a title page and two chapters.
- `eki-no-asa.txt`: Japanese in Shift_JIS, written in Aozora Bunko's notation (readings in 《》, notes in ［＃］, the notation header and a 底本 footer), with Windows line ends.
- `bolshoy-dom.txt`: Russian in Windows-1251, with no byte-order mark.
- `la-casa-del-rio.srt` and `.vtt`: subtitles as people share them: a byte-order mark, italics, colour, `{\an8}`, music signs, an entity, a cue that lasts no time; a WebVTT header, a note, a style block, placements, voices and classes.
- `el-reloj-de-la-montana.mobi` and `.azw3`: the test book "El reloj de la montaña" (`spanish()` in `e2e/fixtures/books.mjs`), made with kindling (`cargo install kindling-mobi`):
  `kindling-cli build --no-validate --no-embed-source [--legacy-mobi] spanish.epub -o el-reloj-de-la-montana.<mobi|azw3>`.
- `empty.txt`: blank lines only.
