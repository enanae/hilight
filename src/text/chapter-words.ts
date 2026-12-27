/**
 * The words books head their chapters and parts with, in every language HiLight reads and a few more, as the pieces of a
 * regular expression. Four places read headings (the import of a text file, the place a book opens at, the list of
 * chapters, and finding a chapter in another edition), and each had a list of its own: Ukrainian and Indonesian were in
 * none of them, so a text with "Розділ 1" or "Bab 1" was cut into parts of a few minutes instead (25 Dec 2026).
 */

/** "Chapter": words that begin a paragraph of a story so seldom that any word may follow ("Chapter One"). */
export const CHAPTER_WORDS =
  'chapter|kapitel|capítulo|capitulo|chapitre|capitolo|hoofdstuk|kapittel|kappale|luku|rozdział|kapitola|fejezet|bölüm|глава|розділ|bab|κεφάλαιο|chương|บทที่|अध्याय|الفصل|פרק';

/** "Part" and "book": words that stories use for other things too ("Phần lớn", "most of"), so a number must follow. */
export const PART_WORDS = 'part|teil|parte|partie|deel|del|osa|część|часть|частина|bagian|phần|ภาคที่|ภาค|भाग|الجزء|kısım|book|libro|livre|buch';

