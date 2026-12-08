/** Small family files for the tests of word families (src/families). */
import type { LettersData, RootsData, SyllablesData } from '../src/families/families';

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
  words: { 학교: { g: 'school', h: '學校' }, 학생: { g: 'student', h: '學生' }, 대학: { g: 'university', h: '大學' }, 생일: { g: 'birthday', h: '生日' } },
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
