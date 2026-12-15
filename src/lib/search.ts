import { CATEGORIES } from '@/lib/categories';
import type { ToolMeta } from '@/tools/_types';

export type PasteKind =
  | 'url'
  | 'jwt'
  | 'json'
  | 'timestamp'
  | 'base64'
  | 'color'
  | 'text';

export type PasteAnalysis = {
  kind: PasteKind;
  label: string;
  /** Higher is a stronger match; 0 means no detection. */
  confidence: number;
  suggestions: string[];
};

const URL_RE = /^https?:\/\/[^\s]+$/i;
const JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/;
const COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const BASE64_RE = /^(?:[A-Za-z0-9+/]{4}){2,}(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/**
 * "Paste anything" classifier. Pure and shared by home search and tests.
 * A JWT is checked before JSON/base64 because its payload is base64url JSON.
 */
export function analyzePasted(raw: string): PasteAnalysis {
  const input = raw.trim();
  if (!input) {
    return { kind: 'text', label: 'Text', confidence: 0, suggestions: [] };
  }

  if (URL_RE.test(input)) {
    return {
      kind: 'url',
      label: 'Looks like a link',
      confidence: 1,
      suggestions: ['qr-code-generator', 'url-parser', 'redirect-tracer'],
    };
  }

  if (JWT_RE.test(input) && input.split('.').length === 3) {
    return {
      kind: 'jwt',
      label: 'Looks like a JWT',
      confidence: 0.95,
      suggestions: ['jwt-decoder', 'base64-text'],
    };
  }

  if ((input.startsWith('{') && input.endsWith('}')) || (input.startsWith('[') && input.endsWith(']'))) {
    try {
      JSON.parse(input);
      return {
        kind: 'json',
        label: 'Looks like JSON',
        confidence: 0.95,
        suggestions: ['json-formatter'],
      };
    } catch {
      // Not valid JSON; continue with other heuristics.
    }
  }

  if (/^\d{10}$/.test(input) || /^\d{13}$/.test(input)) {
    const n = Number(input);
    const ms = input.length === 10 ? n * 1000 : n;
    const year = new Date(ms).getUTCFullYear();
    if (year >= 1990 && year <= 2200) {
      return {
        kind: 'timestamp',
        label: 'Looks like a Unix timestamp',
        confidence: 0.9,
        suggestions: ['unix-timestamp-converter'],
      };
    }
  }

  if (COLOR_RE.test(input)) {
    return {
      kind: 'color',
      label: 'Looks like a colour',
      confidence: 0.85,
      suggestions: ['color-converter', 'contrast-checker'],
    };
  }

  if (input.length >= 8 && BASE64_RE.test(input)) {
    return {
      kind: 'base64',
      label: 'Looks like Base64',
      confidence: 0.7,
      suggestions: ['base64-text'],
    };
  }

  return {
    kind: 'text',
    label: 'Text',
    confidence: 0.2,
    suggestions: ['word-counter', 'text-diff', 'base64-text'],
  };
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '');
}

function tokenize(query: string): string[] {
  return normalizeText(query)
    .replace(/[^\p{L}\p{N}+#.\s-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Field-weighted substring search. Returns tools sorted by descending score. */
export function searchTools(tools: ToolMeta[], rawQuery: string, limit = 24): ToolMeta[] {
  const query = normalizeText(rawQuery.trim());
  if (!query) return tools.slice(0, limit);
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];

  const scored = tools
    .map((tool) => {
      const name = normalizeText(tool.name);
      const description = normalizeText(tool.description);
      const keywords = normalizeText(tool.keywords.join(' '));
      const category = normalizeText(CATEGORIES[tool.category].name);
      const slug = normalizeText(tool.slug.replace(/-/g, ' '));
      const haystack = `${name} ${description} ${keywords} ${category} ${slug}`;

      let score = 0;
      if (name === query) score += 120;
      if (name.startsWith(query)) score += 60;
      if (name.includes(query)) score += 35;
      if (keywords.includes(query)) score += 20;
      if (description.includes(query)) score += 10;

      let matchedTokens = 0;
      for (const token of tokens) {
        if (haystack.includes(token)) {
          matchedTokens += 1;
          score += 4;
          if (name.includes(token)) score += 8;
        }
      }
      // Every token should match something; single-token queries are handled above.
      if (matchedTokens < tokens.length) score -= 15;
      if (tool.accepts) {
        try {
          score += Math.round(tool.accepts(rawQuery) * 25);
        } catch {
          // A malformed paste must never break search.
        }
      }
      return { tool, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name));

  return scored.slice(0, limit).map((item) => item.tool);
}

/** Build a hash-only prefill link. Sensitive tools must never use this. */
export function buildPrefillHref(slug: string, input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `/t/${slug}#i=${encoded}`;
}
