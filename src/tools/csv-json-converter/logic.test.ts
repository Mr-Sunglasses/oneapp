import { describe, expect, it } from 'vitest';
import { csvToJson, jsonToCsv } from './logic';

describe('CSV and JSON converter', () => {
  it('converts CSV with headers to JSON and keeps columns', () => {
    const result = csvToJson('name,city\nAda,London\n"Grace, Hopper",New York');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.columns).toEqual(['name', 'city']);
    expect(result.rows[1]).toEqual({ name: 'Grace, Hopper', city: 'New York' });
    expect(JSON.parse(result.output)).toHaveLength(2);
  });

  it('converts JSON objects to CSV and unions columns', () => {
    const result = jsonToCsv('[{"a":1,"b":"x"},{"a":2,"c":true}]');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.columns).toEqual(['a', 'b', 'c']);
    expect(result.output).toContain('a,b,c');
    expect(result.output).toContain('1,x,');
    expect(result.output).toContain('2,,true');
  });

  it('handles object values and single objects', () => {
    const result = jsonToCsv('{"name":"test","nested":{"x":1}}');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.output).toContain('"{""x"":1}"');
  });

  it('neutralizes formula-like CSV strings without touching numbers or booleans', () => {
    const result = jsonToCsv(
      JSON.stringify([
        { eq: '=1+1', plus: '+2', minus: '-3', at: '@cmd', tab: '\tx', cr: '\rx', num: -4, bool: true },
      ]),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.output).toContain("'=1+1");
    expect(result.output).toContain("'+2");
    expect(result.output).toContain("'-3");
    expect(result.output).toContain("'@cmd");
    expect(result.output).toContain("'\tx");
    expect(result.output).toContain("'\rx");
    expect(result.output).toContain(',-4,true');
  });

  it('rejects empty, malformed and non-object input', () => {
    expect(csvToJson('').ok).toBe(false);
    expect(jsonToCsv('').ok).toBe(false);
    expect(jsonToCsv('{bad').ok).toBe(false);
    expect(jsonToCsv('[1,2]').ok).toBe(false);
    expect(jsonToCsv('"text"').ok).toBe(false);
  });
});
