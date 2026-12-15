export type SlugOptions = {
  separator: '-' | '_';
  lowercase: boolean;
  maxLength: number;
};

export const DEFAULT_SLUG_OPTIONS: SlugOptions = {
  separator: '-',
  lowercase: true,
  maxLength: 80,
};

export function toSlug(text: string, options: SlugOptions = DEFAULT_SLUG_OPTIONS): string {
  const separator = options.separator === '_' ? '_' : '-';
  let value = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, separator)
    .replace(new RegExp(`\\${separator}{2,}`, 'g'), separator)
    .replace(new RegExp(`^\\${separator}|\\${separator}$`, 'g'), '');
  value = options.lowercase ? value.toLocaleLowerCase() : value;
  const limit = Math.max(1, Math.min(200, Math.round(options.maxLength)));
  if (value.length > limit) {
    value = value.slice(0, limit);
    // Do not leave a separator dangling after truncation.
    value = value.replace(new RegExp(`\\${separator}+$`), '');
  }
  return value;
}
