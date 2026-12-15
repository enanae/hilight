/** Small family files for the tests of word families (src/families). */
import type { CharactersData, LettersData, RootsData, SyllablesData } from '../src/families/families';

export const SPANISH: RootsData = {
  format: 1,
  kind: 'roots',
  words: {
    hacer: { g: 'to do, perform', e: 'From Old Spanish fazer' },
    deshacer: { g: 'to undo', p: ['des-', 'hacer'] },
    rehacer: { g: 'to redo', p: ['re-', 'hacer'] },
    quehacer: { g: 'chore' },
  },
  families: { hacer: ['deshacer', 'rehacer', 'quehacer'] },
  roots: { deshacer: 'hacer', rehacer: 'hacer', quehacer: 'hacer' },
  stems: { hacer: 'hac' },
  affixes: { 'des-': 'undoing', 're-': 'again' },
};

export const KOREAN: SyllablesData = {
  format: 1,
  kind: 'syllables',
  words: { 학교: { g: 'school', h: '學校' }, 학생: { g: 'student', h: '學生' }, 대학: { g: 'university', h: '大學' }, 생일: { g: 'birthday', h: '生日' }, 생일날: { g: 'birthday', h: '生日날' } },
  syllables: { 학學: ['학교', '학생', '대학'], 생生: ['학생', '생일'] },
  hanja: { 學: ['학', 'to learn'], 生: ['생', 'life'], 大: ['대', 'big'] },
};

/** Arabic: the words of the root ك ت ب, with their vowels, and one word of another root (WF4). */
export const ARABIC: LettersData = {
  format: 1,
  kind: 'letters',
  words: {
    كتب: { g: 'to write', v: 'كَتَبَ' },
    كتاب: { g: 'book', v: 'كِتَاب' },
    كاتب: { g: 'writer', v: 'كَاتِب' },
    مكتبة: { g: 'library', v: 'مَكْتَبَة' },
    قال: { g: 'to say', v: 'قَالَ' },
    قول: { g: 'saying', v: 'قَوْل' },
  },
  families: { 'ك ت ب': ['كتب', 'كتاب', 'كاتب', 'مكتبة'], 'ق و ل': ['قال', 'قول'] },
  roots: { كتب: 'ك ت ب', كتاب: 'ك ت ب', كاتب: 'ك ت ب', مكتبة: 'ك ت ب', قال: 'ق و ل', قول: 'ق و ل' },
  basics: { 'ك ت ب': 'كتب', 'ق و ل': 'قال' },
};

/** A small Chinese file: 学/學 words in both scripts, 校 words, a meaning for 学 only. */
export const CHINESE: CharactersData = {
  format: 1,
  kind: 'characters',
  language: 'zh',
  words: {
    学校: { g: 'school', r: 'xuéxiào', c: ['xué', 'xiào'], x: 's' },
    學校: { g: 'school', r: 'xuéxiào', c: ['xué', 'xiào'], x: 't' },
    大学: { g: 'university', r: 'dàxué', c: ['dà', 'xué'], x: 's' },
    大學: { g: 'university', r: 'dàxué', c: ['dà', 'xué'], x: 't' },
    学生: { g: 'student', r: 'xuéshēng', c: ['xué', 'shēng'], x: 's' },
    學生: { g: 'student', r: 'xuéshēng', c: ['xué', 'shēng'], x: 't' },
    校长: { g: 'principal', r: 'xiàozhǎng', c: ['xiào', 'zhǎng'], x: 's' },
    校長: { g: 'principal', r: 'xiàozhǎng', c: ['xiào', 'zhǎng'], x: 't' },
    高校: { g: 'university', r: 'gāoxiào', c: ['gāo', 'xiào'] },
  },
  characters: {
    学: ['学校', '大学', '学生'],
    學: ['學校', '大學', '學生'],
    校: ['学校', '學校', '校长', '校長', '高校'],
  },
  meanings: { 学: 'to learn, to study', 學: 'to learn, to study' },
};

/** A small Japanese file: 学 and 食 words, with kana in some. */
export const JAPANESE: CharactersData = {
  format: 1,
  kind: 'characters',
  language: 'ja',
  words: {
    学校: { g: 'school', r: 'がっこう', c: ['がっ', 'こう'] },
    大学: { g: 'a university', r: 'だいがく', c: ['だい', 'がく'] },
    学ぶ: { g: 'to study', r: 'まなぶ', c: ['まな', ''] },
    高校: { g: 'high school', r: 'こうこう', c: ['こう', 'こう'] },
    食べる: { g: 'to eat', r: 'たべる', c: ['た', '', ''] },
    食事: { g: 'meal', r: 'しょくじ', c: ['しょく', 'じ'] },
  },
  characters: {
    学: ['学校', '大学', '学ぶ'],
    校: ['学校', '高校'],
    食: ['食べる', '食事'],
  },
  meanings: { 学: 'learning' },
};
