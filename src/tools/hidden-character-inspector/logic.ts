/** Rendering every code point in a huge paste would freeze the page. */
export const MAX_DISPLAYED_CHARACTERS = 2000;

export type CharacterInfo = {
  index: number;
  char: string;
  codePoint: number;
  hex: string;
  name: string;
  invisible: boolean;
  suspicious: boolean;
};

const NAMED: Record<number, { name: string; invisible?: boolean; suspicious?: boolean }> = {
  0x09: { name: 'Tab', invisible: true },
  0x0a: { name: 'Line feed', invisible: true },
  0x0d: { name: 'Carriage return', invisible: true },
  0x20: { name: 'Space', invisible: true },
  0x7f: { name: 'Delete', invisible: true, suspicious: true },
  0x061c: { name: 'Arabic letter mark', invisible: true, suspicious: true },
  0x00a0: { name: 'No-break space', invisible: true, suspicious: true },
  0x00ad: { name: 'Soft hyphen', invisible: true, suspicious: true },
  0x1680: { name: 'Ogham space mark', invisible: true, suspicious: true },
  0x180e: { name: 'Mongolian vowel separator', invisible: true, suspicious: true },
  0x2000: { name: 'En quad', invisible: true, suspicious: true },
  0x2001: { name: 'Em quad', invisible: true, suspicious: true },
  0x2002: { name: 'En space', invisible: true, suspicious: true },
  0x2003: { name: 'Em space', invisible: true, suspicious: true },
  0x2004: { name: 'Three-per-em space', invisible: true, suspicious: true },
  0x2005: { name: 'Four-per-em space', invisible: true, suspicious: true },
  0x2006: { name: 'Six-per-em space', invisible: true, suspicious: true },
  0x2007: { name: 'Figure space', invisible: true, suspicious: true },
  0x2008: { name: 'Punctuation space', invisible: true, suspicious: true },
  0x2009: { name: 'Thin space', invisible: true, suspicious: true },
  0x200a: { name: 'Hair space', invisible: true, suspicious: true },
  0x200b: { name: 'Zero-width space', invisible: true, suspicious: true },
  0x200c: { name: 'Zero-width non-joiner', invisible: true, suspicious: true },
  0x200d: { name: 'Zero-width joiner', invisible: true, suspicious: true },
  0x200e: { name: 'Left-to-right mark', invisible: true, suspicious: true },
  0x200f: { name: 'Right-to-left mark', invisible: true, suspicious: true },
  0x2028: { name: 'Line separator', invisible: true, suspicious: true },
  0x2029: { name: 'Paragraph separator', invisible: true, suspicious: true },
  0x202a: { name: 'Left-to-right embedding', invisible: true, suspicious: true },
  0x202b: { name: 'Right-to-left embedding', invisible: true, suspicious: true },
  0x202c: { name: 'Pop directional formatting', invisible: true, suspicious: true },
  0x202d: { name: 'Left-to-right override', invisible: true, suspicious: true },
  0x202e: { name: 'Right-to-left override', invisible: true, suspicious: true },
  0x2060: { name: 'Word joiner', invisible: true, suspicious: true },
  0x2066: { name: 'Left-to-right isolate', invisible: true, suspicious: true },
  0x2067: { name: 'Right-to-left isolate', invisible: true, suspicious: true },
  0x2068: { name: 'First strong isolate', invisible: true, suspicious: true },
  0x2069: { name: 'Pop directional isolate', invisible: true, suspicious: true },
  0xfeff: { name: 'Byte order mark / zero-width no-break space', invisible: true, suspicious: true },
};

function isControl(codePoint: number): boolean {
  return (codePoint >= 0 && codePoint < 0x20 && codePoint !== 0x09 && codePoint !== 0x0a && codePoint !== 0x0d) || (codePoint >= 0x7f && codePoint <= 0x9f);
}

export function inspectCharacters(text: string): CharacterInfo[] {
  return Array.from(text).map((char, index) => {
    const codePoint = char.codePointAt(0) ?? 0;
    const known = NAMED[codePoint];
    const invisible = known?.invisible ?? isControl(codePoint) ?? false;
    const suspicious = known?.suspicious ?? isControl(codePoint);
    return {
      index,
      char,
      codePoint,
      hex: `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`,
      name: known?.name ?? (isControl(codePoint) ? 'Control character' : codePoint > 0xffff ? 'Emoji / supplementary character' : 'Visible character'),
      invisible,
      suspicious,
    };
  });
}

export function hiddenCharacterSummary(text: string): { total: number; invisible: number; suspicious: number } {
  const rows = inspectCharacters(text);
  return {
    total: rows.length,
    invisible: rows.filter((row) => row.invisible).length,
    suspicious: rows.filter((row) => row.suspicious).length,
  };
}

/** Normalise suspicious whitespace but preserve meaningful spaces and newlines. */
export function cleanHiddenCharacters(text: string): string {
  return text
    .replace(/[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u00a0\u1680\u2000-\u200a\u2028\u2029]/g, ' ')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '');
}
