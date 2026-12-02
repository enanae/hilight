/** Small family files for the tests of word families (src/families). */
import type { RootsData, SyllablesData } from '../src/families/families';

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
