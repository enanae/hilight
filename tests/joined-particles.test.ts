/** A Japanese particle is shown as part of the word before it, as a Korean one is (Ane, 1 Jan 2027). */
import { beforeEach, describe, expect, it } from 'vitest';
import { joinedParticles, wordOfParticle } from '../src/app/joined-particles';
import { answerShownAs } from '../src/reader/joined-words';
import { stopsAt } from '../src/reader/word-stops';
import { withParticles } from '../src/app/components/word-panel/use-word-parts';

const word = (text: string, wordClass: string) => `<span class="hl-word" data-word="${text}" data-class="${wordClass}" data-level="0">${text}</span>`;
const particle = (text: string, wordClass = 'Particle') => `<span class="hl-word" data-word="${text}" data-class="${wordClass}" data-grammar="" data-level="0">${text}</span>`;
const spanOf = (text: string) => [...document.querySelectorAll<HTMLElement>('.hl-word')].find((span) => span.textContent === text)!;
const added = (text: string, language = 'ja') => joinedParticles(spanOf(text), language).map(({ part }) => `${part.text} ${part.meaning}`);

beforeEach(() => {
  document.body.innerHTML = `<p>${word('本', 'Noun')}${particle('を')}${word('読む', 'Verb')}${particle('の', 'Noun')}${particle('が')}${word('好き', 'Adjective')}！${particle('も')}</p>`;
});

describe('particles after a Japanese word', () => {
  it('belong to the word, each with what it adds', () => {
    expect(added('本')).toEqual(['〜を marks the object']);
    expect(added('読む')).toEqual(['〜の like “-ing”; the one', '〜が marks the subject']);
    expect(wordOfParticle(spanOf('を'), 'ja')).toBe(spanOf('本'));
    expect(wordOfParticle(spanOf('が'), 'ja')).toBe(spanOf('読む'));
  });

  it('stand alone after a mark, and no other word belongs to another', () => {
    expect(added('好き')).toEqual([]);
    expect(wordOfParticle(spanOf('も'), 'ja')).toBeNull();
    expect(wordOfParticle(spanOf('読む'), 'ja')).toBeNull();
  });

  it('are left as they are in a saved phrase', () => {
    const phrase = document.createElement('span');
    phrase.className = 'hl-chunk';
    phrase.dataset.chunk = '1';
    spanOf('を').before(phrase);
    phrase.append(spanOf('を'), spanOf('読む'));
    expect(wordOfParticle(spanOf('を'), 'ja')).toBeNull();
    expect(added('本')).toEqual([]);
  });

  it('are no stop of their own, at every word', () => {
    answerShownAs((span) => wordOfParticle(span, 'ja') ?? span);
    const stops = [...document.querySelectorAll<HTMLElement>('.hl-word')].filter((span) => stopsAt(span, 'every'));
    expect(stops.map((span) => span.textContent)).toEqual(['本', '読む', '好き', 'も']);
    answerShownAs((span) => span);
  });

  it('follow きれい and 嫌い as they follow a noun', () => {
    document.body.innerHTML = `<p>${word('きれい', 'Adjective')}${particle('な')}${word('部屋', 'Noun')}、${word('嫌い', 'Adjective')}${particle('が')}</p>`;
    expect(added('きれい')).toEqual(['〜な joins it to the next word; (at the end) isn’t it?']);
    expect(added('嫌い')).toEqual(['〜が marks the subject']);
  });

  it('say what they do where they join a clause', () => {
    document.body.innerHTML = `<p>${word('高い', 'Adjective')}${particle('が')}、${word('静か', 'Adjective')}${particle('が')}、${word('行く', 'Verb')}${particle('から')}</p>`;
    expect(added('高い')).toEqual(['〜が but, although; and']);
    expect(added('静か')).toEqual(['〜が marks the subject']);
    expect(added('行く')).toEqual(['〜から because, so; after']);
  });

  it('are joined in Japanese only', () => {
    expect(added('本', 'zh')).toEqual([]);
    expect(wordOfParticle(spanOf('を'), 'ko')).toBeNull();
  });

  it('come last in the row, after the endings or parts of the word', () => {
    const row = { kind: 'parts' as const, parts: [{ text: '〜た', meaning: 'past' }] };
    expect(withParticles(row, [{ text: '〜から', meaning: 'because, so' }])).toEqual({ kind: 'parts', parts: [...row.parts, { text: '〜から', meaning: 'because, so' }] });
    expect(withParticles(null, [])).toBeNull();
  });
});
