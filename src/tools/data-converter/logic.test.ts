import { describe, expect, it } from 'vitest';
import { convertData, MAX_DATA_CONVERTER_BYTES, parseData, serializeData } from './logic';

describe('data converter', () => {
  it('converts JSON to YAML, TOML and XML', () => {
    const json = '{"name":"OneApp","port":3000,"tags":["tools","private"]}';
    const yaml = convertData(json, 'json', 'yaml');
    expect(yaml.ok && yaml.output).toContain('name: OneApp');
    const toml = convertData(json, 'json', 'toml');
    expect(toml.ok && toml.output).toContain('name = "OneApp"');
    const xml = convertData(json, 'json', 'xml');
    expect(xml.ok && xml.output).toContain('<name>OneApp</name>');
    expect(xml.ok && xml.output).toContain('<tags>tools</tags>');
  });

  it('parses YAML, TOML and XML back into objects', () => {
    expect(parseData('name: test\nport: 80', 'yaml')).toEqual({ name: 'test', port: 80 });
    expect(parseData('name = "test"\nport = 80', 'toml')).toEqual({ name: 'test', port: 80 });
    const xml = parseData('<server enabled="true"><name>OneApp</name></server>', 'xml') as { server: Record<string, unknown> };
    expect(xml.server.name).toBe('OneApp');
    expect(xml.server['@_enabled']).toBe(true);
  });

  it('round-trips and handles same-format passthrough', () => {
    const value = { a: 1, nested: { b: 'two' } };
    for (const format of ['json', 'yaml', 'toml'] as const) {
      expect(parseData(serializeData(value, format), format)).toEqual(value);
    }
    expect(convertData('same', 'json', 'json')).toEqual({ ok: true, output: 'same' });
  });

  it('reports helpful errors', () => {
    expect(convertData('', 'json', 'yaml').ok).toBe(false);
    expect(convertData('{bad', 'json', 'yaml').ok).toBe(false);
    expect(convertData('[1,2]', 'json', 'toml').ok).toBe(false);
  });

  it('rejects input over the 1 MB cap', () => {
    const result = convertData('{}' + ' '.repeat(MAX_DATA_CONVERTER_BYTES), 'json', 'yaml');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('1 MB');
    // Same-format passthrough is also bounded.
    expect(convertData(' '.repeat(MAX_DATA_CONVERTER_BYTES + 1), 'json', 'json').ok).toBe(false);
  });
});
