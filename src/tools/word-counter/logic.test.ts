import { describe, expect, it } from 'vitest';
import { analyzeText, formatDuration, formatStats, MAX_WORD_COUNTER_BYTES, validateWordCounterInput } from './logic';

describe('analyzeText', () => {
  it('returns zeroes for empty text', () => {
    expect(analyzeText('')).toEqual({
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      sentences: 0,
      paragraphs: 0,
      lines: 0,
      readingSeconds: 0,
      speakingSeconds: 0,
      longestWordLength: 0,
    });
  });

  it('counts words, sentences, paragraphs and lines', () => {
    const text = 'Hello world. This is a test!\n\nSecond paragraph here.\nAnother line.';
    const stats = analyzeText(text);
    expect(stats.words).toBe(11);
    expect(stats.sentences).toBe(4);
    expect(stats.paragraphs).toBe(2);
    expect(stats.lines).toBe(4);
    expect(stats.longestWordLength).toBe(9);
  });

  it('counts grapheme clusters for emoji and accents', () => {
    const stats = analyzeText('👨‍👩‍👧‍👦 café');
    // Intl.Segmenter does not treat the family emoji as a word-like segment.
    expect(stats.words).toBe(1);
    expect(stats.characters).toBe(6);
    expect(stats.charactersNoSpaces).toBe(5);
  });

  it('handles CJK text without spaces', () => {
    const stats = analyzeText('你好世界。这是测试。');
    expect(stats.words).toBeGreaterThanOrEqual(2);
    expect(stats.sentences).toBe(2);
  });

  it('estimates reading and speaking time', () => {
    const stats = analyzeText(Array.from({ length: 200 }, () => 'word').join(' '));
    expect(stats.readingSeconds).toBe(60);
    expect(stats.speakingSeconds).toBe(93);
    expect(formatDuration(stats.readingSeconds)).toBe('1 min');
    expect(formatDuration(93)).toBe('1 min 33 sec');
    expect(formatDuration(0)).toBe('0 sec');
    expect(formatStats(stats)).toContain('Words: 200');
  });

  it('caps oversized input', () => {
    expect(validateWordCounterInput('hello')).toEqual({ ok: true });
    const validation = validateWordCounterInput('a'.repeat(MAX_WORD_COUNTER_BYTES + 1));
    expect(validation.ok).toBe(false);
    if (!validation.ok) expect(validation.error).toContain('1 MB');
  });
});
