import { checkTextInputSize, MAX_CASE_CONVERTER_BYTES } from '@/lib/input-caps';

export { MAX_CASE_CONVERTER_BYTES };

export type CaseConverterValidation = { ok: true } | { ok: false; error: string };

export function validateCaseConverterInput(text: string): CaseConverterValidation {
  const check = checkTextInputSize(text, MAX_CASE_CONVERTER_BYTES, 'This text');
  return check.ok ? { ok: true } : { ok: false, error: check.error };
}

export const CASE_STYLES = ['lower', 'upper', 'title', 'sentence', 'camel', 'pascal', 'snake', 'kebab', 'constant'] as const;
export type CaseStyle = (typeof CASE_STYLES)[number];

export const CASE_STYLE_LABELS: Record<CaseStyle, string> = {
  lower: 'lowercase',
  upper: 'UPPERCASE',
  title: 'Title Case',
  sentence: 'Sentence case',
  camel: 'camelCase',
  pascal: 'PascalCase',
  snake: 'snake_case',
  kebab: 'kebab-case',
  constant: 'CONSTANT_CASE',
};

export function splitWords(text: string): string[] {
  return text
    .normalize('NFKC')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function lowerWords(text: string): string[] {
  return splitWords(text).map((word) => word.toLocaleLowerCase());
}

export function convertCase(text: string, style: CaseStyle): string {
  if (!text) return '';
  if (!validateCaseConverterInput(text).ok) return '';
  const words = splitWords(text);
  const lower = lowerWords(text);
  switch (style) {
    case 'lower':
      return text.toLocaleLowerCase();
    case 'upper':
      return text.toLocaleUpperCase();
    case 'title':
      return text.replace(/\p{L}[\p{L}\p{N}'’]*/gu, (word) => word.charAt(0).toLocaleUpperCase() + word.slice(1).toLocaleLowerCase());
    case 'sentence': {
      const lowerText = text.toLocaleLowerCase();
      return lowerText.replace(/(^|[.!?]\s+|\n)(\p{L})/gu, (_match, prefix: string, letter: string) => prefix + letter.toLocaleUpperCase());
    }
    case 'camel':
      return words
        .map((word, index) => (index === 0 ? word.toLocaleLowerCase() : word.charAt(0).toLocaleUpperCase() + word.slice(1).toLocaleLowerCase()))
        .join('');
    case 'pascal':
      return words.map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1).toLocaleLowerCase()).join('');
    case 'snake':
      return lower.join('_');
    case 'kebab':
      return lower.join('-');
    case 'constant':
      return words.map((word) => word.toLocaleUpperCase()).join('_');
    default:
      return text;
  }
}
