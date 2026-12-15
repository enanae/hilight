// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { LANGUAGES, samplePage } from '../src/app/state';

describe('the start page drawing (story GS1)', () => {
  it('finds the fox and then the dog in the sample sentence of every language', () => {
    for (const { code } of LANGUAGES) {
      const page = samplePage(code);
      expect(page, code).not.toBeNull();
      const { before, fox, between, dog, after } = page!;
      expect(before + fox + between + dog + after, code).not.toBe('');
      expect(fox.length * dog.length, code).toBeGreaterThan(0);
    }
  });

  it('marks the form the sentence uses, as in Russian', () => {
    expect(samplePage('ru')).toMatchObject({ fox: 'лиса', dog: 'собаку' });
    expect(samplePage('en')).toMatchObject({ before: 'The quick brown ', fox: 'fox', dog: 'dog', after: '.' });
  });

  it('takes the dog after the fox when one word holds the other, as in Thai', () => {
    const page = samplePage('th')!;
    expect(page.before).toBe('');
    expect(page.fox).toBe('สุนัขจิ้งจอก');
    expect(page.between.length).toBeGreaterThan(0);
  });
});
