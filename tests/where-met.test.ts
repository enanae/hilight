/** The sentence kept for a word's practice card when it is opened or marked (app/note-opening.ts). */
import { beforeEach, describe, expect, it } from 'vitest';
import { lastEncounter } from '../src/app/encounters';
import { noteEncounter, noteFirstMet } from '../src/app/note-opening';
import { language, type DefinitionPopup } from '../src/app/state';

type Popup = Omit<DefinitionPopup, 'result'>;

const word = (key: string, text = key) => `<span class="hl-word" data-word="${key}">${text}</span>`;
const span = (key: string, inside: string) => document.querySelector<HTMLElement>(`${inside} [data-word="${key}"]`)!;
const kept = (key: string) => lastEncounter('es', key)?.sentence;

function open(key: string, inside: string): Popup {
  const popup = { word: key } as Popup;
  noteEncounter(span(key, inside), key, popup);
  return popup;
}

beforeEach(() => {
  localStorage.clear();
  language.value = 'es';
  document.body.innerHTML =
    `<h1>¿${word('qué', 'Qué')} ${word('estás')} ${word('haciendo')}?</h1>` +
    `<h2>${word('nivel', 'Nivel')} 1</h2>` +
    `<p class="short">${word('estoy', 'Estoy')} ${word('cantando')}.</p>` +
    `<p class="long">${word('mi', 'Mi')} ${word('hermana')} ${word('está')} ${word('cantando')}.</p>` +
    `<nav>${word('sigue', 'Sigue')} ${word('cantando')} ${word('así')}.</nav>`;
});

describe('the sentence a word was met in', () => {
  it('is kept when it has only two words, as the easiest stories have', () => {
    noteFirstMet(span('cantando', '.short'), 'cantando');
    expect(kept('cantando')).toBe('Estoy cantando.');
  });

  it('is kept when it is a title that is a whole sentence', () => {
    open('haciendo', 'h1');
    expect(kept('haciendo')).toBe('¿Qué estás haciendo?');
  });

  it('is the first in the text with the word when it was opened in a title', () => {
    document.body.insertAdjacentHTML('afterbegin', `<h1>${word('hermana', 'Hermana')}</h1>`);
    open('hermana', 'h1');
    expect(kept('hermana')).toBe('Mi hermana está cantando.');
  });

  it('is the heading itself when the text has the word nowhere else', () => {
    open('nivel', 'h2');
    expect(kept('nivel')).toBe('Nivel 1');
  });

  it('is not kept from the book’s own contents', () => {
    open('sigue', 'nav');
    expect(kept('sigue')).toBeUndefined();
  });

  it('gives way to a sentence of the text, looked up or only marked, when it was only a heading', () => {
    open('nivel', 'h2');
    document.body.insertAdjacentHTML('beforeend', `<p class="later">El ${word('nivel')} del agua sube.</p>`);
    noteFirstMet(span('nivel', '.later'), 'nivel');
    expect(kept('nivel')).toBe('El nivel del agua sube.');
  });

  it('gives way to a longer one, and never replaces it', () => {
    open('cantando', '.short');
    open('cantando', '.long');
    expect(kept('cantando')).toBe('Mi hermana está cantando.');
    open('cantando', '.short');
    expect(kept('cantando')).toBe('Mi hermana está cantando.');
  });

  it('is not shown as the last place when the word is opened there again', () => {
    open('cantando', '.short');
    expect(open('cantando', '.short').lastSeen).toBeUndefined();
    expect(open('cantando', '.long').lastSeen?.sentence).toBe('Estoy cantando.');
  });
});
