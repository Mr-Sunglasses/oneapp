export const EMOJI_CATEGORIES = [
  'smileys',
  'people',
  'animals',
  'food',
  'activities',
  'travel',
  'objects',
  'symbols',
  'flags',
] as const;

export type EmojiCategory = (typeof EMOJI_CATEGORIES)[number];

export const EMOJI_CATEGORY_LABELS: Record<EmojiCategory, string> = {
  smileys: 'Smileys & emotion',
  people: 'People & body',
  animals: 'Animals & nature',
  food: 'Food & drink',
  activities: 'Activities',
  travel: 'Travel & places',
  objects: 'Objects',
  symbols: 'Symbols',
  flags: 'Flags',
};

export type EmojiItem = {
  char: string;
  name: string;
  keywords: string[];
  category: EmojiCategory;
};

export type EmojiGroup = {
  category: EmojiCategory;
  items: EmojiItem[];
};

function normalize(value: string): string {
  return value.toLocaleLowerCase().normalize('NFKC').trim();
}

function scoreTerm(name: string, keywords: readonly string[], term: string): number {
  let best = 0;
  if (name === term) best = 100;
  else if (name.startsWith(term)) best = 60;
  else if (name.includes(term)) best = 40;
  if (best < 40) {
    if (keywords.includes(term)) best = Math.max(best, 35);
    else if (keywords.some((keyword) => keyword.startsWith(term))) best = Math.max(best, 25);
    else if (keywords.some((keyword) => keyword.includes(term))) best = Math.max(best, 15);
  }
  return best;
}

/**
 * Filter emojis by category and query, ranked by how closely the name or
 * keywords match. Multi-word queries require every term to match, and ties
 * keep the original data order.
 */
export function searchEmojis(
  items: readonly EmojiItem[],
  query: string,
  category: EmojiCategory | 'all' = 'all',
): EmojiItem[] {
  const pool = category === 'all' ? items : items.filter((item) => item.category === category);
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return [...pool];

  if (pool.some((item) => item.char === query.trim())) {
    return pool.filter((item) => item.char === query.trim());
  }

  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  const matches: Array<{ item: EmojiItem; score: number; index: number }> = [];

  pool.forEach((item, index) => {
    const name = normalize(item.name);
    const keywords = item.keywords.map(normalize);
    let score = 0;
    for (const term of terms) {
      const termScore = scoreTerm(name, keywords, term);
      if (termScore === 0) return;
      score += termScore;
    }
    if (name === normalizedQuery) score += 20;
    matches.push({ item, score, index });
  });

  matches.sort((a, b) => b.score - a.score || a.index - b.index);
  return matches.map((match) => match.item);
}

/** Group emojis into the canonical category order, dropping empty groups. */
export function groupEmojisByCategory(items: readonly EmojiItem[]): EmojiGroup[] {
  const groups: EmojiGroup[] = [];
  for (const category of EMOJI_CATEGORIES) {
    const groupItems = items.filter((item) => item.category === category);
    if (groupItems.length > 0) groups.push({ category, items: groupItems });
  }
  return groups;
}

/** Remove duplicate characters while preserving first-seen order. */
export function dedupeEmojis<T extends { char: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (seen.has(item.char)) continue;
    seen.add(item.char);
    result.push(item);
  }
  return result;
}

export function codePointsOf(char: string): string[] {
  return Array.from(char).map((codePoint) => {
    const hex = codePoint.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0');
    return `U+${hex}`;
  });
}

export function formatCodePoints(char: string): string {
  return codePointsOf(char).join(' ');
}

export function toHtmlEntities(char: string): string {
  return Array.from(char)
    .map((codePoint) => `&#x${codePoint.codePointAt(0)!.toString(16).toUpperCase()};`)
    .join('');
}

/** Move-to-front recent list with de-duplication and a hard cap. */
export function addRecentEmoji(recent: readonly string[], char: string, limit = 16): string[] {
  if (!char || limit <= 0) return recent.slice(0, Math.max(0, limit));
  return [char, ...recent.filter((item) => item !== char)].slice(0, limit);
}
