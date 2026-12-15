import { describe, expect, it } from 'vitest';
import { DEFAULT_LOREM_OPTIONS, generateLorem, loremWordCount } from './logic';

describe('lorem ipsum generator', () => {
  it('generates the requested paragraph and sentence structure', () => {
    const text = generateLorem({ ...DEFAULT_LOREM_OPTIONS, paragraphs: 2, sentencesPerParagraph: 3, wordsPerSentence: 8, seed: 7 });
    const paragraphs = text.split('\n\n');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]!.split('. ').length).toBe(3);
    expect(loremWordCount(text)).toBeGreaterThan(30);
  });

  it('is deterministic for a seed and starts with Lorem ipsum', () => {
    const options = { ...DEFAULT_LOREM_OPTIONS, paragraphs: 1, sentencesPerParagraph: 2, wordsPerSentence: 6, seed: 123 };
    expect(generateLorem(options)).toBe(generateLorem(options));
    expect(generateLorem(options)).not.toBe(generateLorem({ ...options, seed: 124 }));
    expect(generateLorem(options).startsWith('Lorem ipsum')).toBe(true);
  });

  it('can skip the traditional opening and clamps limits', () => {
    const text = generateLorem({ paragraphs: 100, sentencesPerParagraph: 0, wordsPerSentence: 1, startWithLorem: false, seed: 1 });
    expect(text.split('\n\n')).toHaveLength(20);
    expect(text.startsWith('Lorem ipsum')).toBe(false);
    expect(loremWordCount('')).toBe(0);
  });
});
