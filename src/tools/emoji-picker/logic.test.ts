import { describe, expect, it } from 'vitest';
import {
  addRecentEmoji,
  codePointsOf,
  dedupeEmojis,
  EMOJI_CATEGORIES,
  EMOJI_CATEGORY_LABELS,
  formatCodePoints,
  groupEmojisByCategory,
  searchEmojis,
  toHtmlEntities,
  type EmojiItem,
} from './logic';
import { EMOJI_DATA } from './data';

const SAMPLE: EmojiItem[] = [
  { char: '😀', name: 'grinning face', keywords: ['smile', 'happy'], category: 'smileys' },
  { char: '🐱', name: 'cat face', keywords: ['kitty', 'pet'], category: 'animals' },
  { char: '🐶', name: 'dog face', keywords: ['puppy', 'pet'], category: 'animals' },
  { char: '🍕', name: 'pizza', keywords: ['food', 'cheese'], category: 'food' },
];

describe('emoji picker logic', () => {
  it('searches names and keywords case-insensitively', () => {
    expect(searchEmojis(SAMPLE, 'CAT').map((item) => item.char)).toEqual(['🐱']);
    expect(searchEmojis(SAMPLE, 'happy').map((item) => item.char)).toEqual(['😀']);
    expect(searchEmojis(SAMPLE, 'pet').map((item) => item.char)).toEqual(['🐱', '🐶']);
    expect(searchEmojis(SAMPLE, '')).toHaveLength(4);
  });

  it('ranks stronger name matches ahead of keyword-only matches', () => {
    const items: EmojiItem[] = [
      { char: 'a', name: 'a cat', keywords: [], category: 'animals' },
      { char: 'b', name: 'cat', keywords: [], category: 'animals' },
      { char: 'c', name: 'dog', keywords: ['cat'], category: 'animals' },
      { char: 'd', name: 'catalog', keywords: [], category: 'animals' },
    ];
    expect(searchEmojis(items, 'cat').map((item) => item.char)).toEqual(['b', 'd', 'a', 'c']);
  });

  it('requires every term of a multi-word query to match and supports categories', () => {
    expect(searchEmojis(SAMPLE, 'cat pet').map((item) => item.char)).toEqual(['🐱']);
    expect(searchEmojis(SAMPLE, 'face', 'animals').map((item) => item.char)).toEqual(['🐱', '🐶']);
    expect(searchEmojis(SAMPLE, 'pizza', 'animals')).toEqual([]);
    expect(searchEmojis(SAMPLE, '🐶').map((item) => item.char)).toEqual(['🐶']);
  });

  it('groups emojis in canonical category order and drops empty groups', () => {
    const groups = groupEmojisByCategory([...SAMPLE].reverse());
    expect(groups.map((group) => group.category)).toEqual(['smileys', 'animals', 'food']);
    expect(groups.find((group) => group.category === 'animals')?.items.map((item) => item.char)).toEqual(['🐶', '🐱']);
    expect(Object.keys(EMOJI_CATEGORY_LABELS)).toHaveLength(EMOJI_CATEGORIES.length);
  });

  it('dedupes emojis by character while keeping first occurrence', () => {
    const items = [
      { char: '😀', name: 'first' },
      { char: '🐱', name: 'cat' },
      { char: '😀', name: 'second' },
    ];
    expect(dedupeEmojis(items)).toEqual([
      { char: '😀', name: 'first' },
      { char: '🐱', name: 'cat' },
    ]);
  });

  it('formats codepoints and HTML entities for single and multi-codepoint emoji', () => {
    expect(codePointsOf('😀')).toEqual(['U+1F600']);
    expect(formatCodePoints('😀')).toBe('U+1F600');
    expect(formatCodePoints('❤️')).toBe('U+2764 U+FE0F');
    expect(toHtmlEntities('😀')).toBe('&#x1F600;');
    expect(toHtmlEntities('❤️')).toBe('&#x2764;&#xFE0F;');
  });

  it('maintains a capped, deduped move-to-front recent list', () => {
    expect(addRecentEmoji([], '😀')).toEqual(['😀']);
    expect(addRecentEmoji(['😀', '🐱'], '🐱')).toEqual(['🐱', '😀']);
    expect(addRecentEmoji(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
    expect(addRecentEmoji(['a', 'b'], '', 3)).toEqual(['a', 'b']);
    expect(addRecentEmoji(['a', 'b'], 'c', 0)).toEqual([]);
  });

  it('ships a deduped, well-sized local dataset covering every category', () => {
    expect(EMOJI_DATA.length).toBeGreaterThanOrEqual(300);
    expect(EMOJI_DATA.length).toBeLessThanOrEqual(600);
    expect(new Set(EMOJI_DATA.map((item) => item.char)).size).toBe(EMOJI_DATA.length);
    for (const category of EMOJI_CATEGORIES) {
      expect(EMOJI_DATA.some((item) => item.category === category)).toBe(true);
    }
    for (const item of EMOJI_DATA) {
      expect(item.char.length).toBeGreaterThan(0);
      expect(item.name.length).toBeGreaterThan(0);
      expect(item.keywords.length).toBeGreaterThan(0);
    }
  });
});
