import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { checkTextInputSize, MAX_DATA_CONVERTER_BYTES } from '@/lib/input-caps';

export { MAX_DATA_CONVERTER_BYTES };

export type DataFormat = 'json' | 'yaml' | 'toml' | 'xml';
export const DATA_FORMATS: DataFormat[] = ['json', 'yaml', 'toml', 'xml'];

export type ConvertResult = { ok: true; output: string } | { ok: false; error: string };

export function parseData(input: string, format: DataFormat): unknown {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Paste some input first.');
  switch (format) {
    case 'json':
      return JSON.parse(trimmed) as unknown;
    case 'yaml':
      return parseYaml(trimmed) as unknown;
    case 'toml':
      return parseToml(trimmed) as unknown;
    case 'xml': {
      const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', parseTagValue: true, parseAttributeValue: true, trimValues: true });
      return parser.parse(trimmed) as unknown;
    }
  }
}

export function serializeData(value: unknown, format: DataFormat): string {
  switch (format) {
    case 'json':
      return JSON.stringify(value, null, 2);
    case 'yaml':
      return stringifyYaml(value).trimEnd();
    case 'toml': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('TOML needs an object at the top level.');
      return stringifyToml(value as Record<string, unknown>);
    }
    case 'xml': {
      const builder = new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: '@_', format: true, indentBy: '  ' });
      const root = value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value as object).length === 1 ? value : { root: value };
      return String(builder.build(root));
    }
  }
}

export function convertData(input: string, from: DataFormat, to: DataFormat): ConvertResult {
  const size = checkTextInputSize(input, MAX_DATA_CONVERTER_BYTES, 'This input');
  if (!size.ok) return { ok: false, error: size.error };
  if (from === to) return { ok: true, output: input };
  try {
    const value = parseData(input, from);
    return { ok: true, output: serializeData(value, to) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Could not convert that input.' };
  }
}
