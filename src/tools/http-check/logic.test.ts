import { describe, expect, it } from 'vitest';
import {
  classifyStatus,
  describeFetchError,
  findHeader,
  formatElapsed,
  formatHeaderLines,
  formatHttpCheckSummary,
  sanitizeHeaders,
  validateHttpUrl,
  type HttpCheckResponse,
} from './logic';

describe('http-check logic', () => {
  it('accepts absolute http and https URLs and canonicalises them', () => {
    const result = validateHttpUrl('  https://Example.COM/path?q=1#top  ');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.url.href).toBe('https://example.com/path?q=1#top');
    }
    expect(validateHttpUrl('http://example.com:8080/').ok).toBe(true);
  });

  it('rejects missing schemes, other protocols, credentials, control characters and long input', () => {
    expect(validateHttpUrl('').ok).toBe(false);
    expect(validateHttpUrl('example.com').ok).toBe(false);
    expect(validateHttpUrl('ftp://example.com').ok).toBe(false);
    expect(validateHttpUrl('javascript:alert(1)').ok).toBe(false);
    expect(validateHttpUrl('file:///etc/passwd').ok).toBe(false);
    expect(validateHttpUrl('https://user:pass@example.com').ok).toBe(false);
    expect(validateHttpUrl('https://example.com/\nnext').ok).toBe(false);
    expect(validateHttpUrl(`https://example.com/${'a'.repeat(2048)}`).ok).toBe(false);
  });

  it('classifies status codes into display groups', () => {
    expect(classifyStatus(200)).toBe('success');
    expect(classifyStatus(204)).toBe('success');
    expect(classifyStatus(301)).toBe('redirect');
    expect(classifyStatus(404)).toBe('client-error');
    expect(classifyStatus(500)).toBe('server-error');
    expect(classifyStatus(0)).toBe('other');
  });

  it('sanitises headers: lower-case names, no cookies, no control characters, caps', () => {
    const headers = sanitizeHeaders({
      'Content-Type': 'text/html; charset=utf-8',
      'Set-Cookie': 'session=secret',
      'X-Test': 'one\r\ntwo',
      'X-Empty': '',
    });
    expect(headers).toEqual([
      { name: 'content-type', value: 'text/html; charset=utf-8' },
      { name: 'x-empty', value: '' },
      { name: 'x-test', value: 'one two' },
    ]);
    expect(findHeader(headers, 'content-type')).toBe('text/html; charset=utf-8');
    expect(findHeader(headers, 'missing')).toBeUndefined();
  });

  it('caps header and value sizes', () => {
    const source: Record<string, string> = { 'x-long': 'x'.repeat(5000) };
    for (let index = 0; index < 120; index += 1) source[`x-header-${index}`] = 'value';
    const headers = sanitizeHeaders(source);
    expect(headers).toHaveLength(100);
    expect(headers.find((header) => header.name === 'x-long')?.value).toHaveLength(1000);
  });

  it('formats elapsed time for small and large durations', () => {
    expect(formatElapsed(0)).toBe('0 ms');
    expect(formatElapsed(999)).toBe('999 ms');
    expect(formatElapsed(1500)).toBe('1.50 s');
    expect(formatElapsed(12_345)).toBe('12.3 s');
    expect(formatElapsed(-1)).toBe('—');
  });

  it('builds copyable header text and a summary', () => {
    expect(formatHeaderLines([{ name: 'content-type', value: 'text/plain' }])).toBe('content-type: text/plain');
    const response: HttpCheckResponse = {
      requestedUrl: 'https://example.com/',
      finalUrl: 'https://www.example.com/',
      method: 'GET',
      status: 200,
      statusText: 'OK',
      elapsedMs: 123,
      redirects: ['https://www.example.com/'],
      headers: [{ name: 'content-type', value: 'text/html' }],
      contentType: 'text/html',
      bodyBytes: 512,
    };
    const summary = formatHttpCheckSummary(response);
    expect(summary).toContain('GET https://example.com/');
    expect(summary).toContain('Status: 200 OK');
    expect(summary).toContain('Time: 123 ms');
    expect(summary).toContain('Redirects: 1');
    expect(summary).toContain('content-type: text/html');
  });

  it('maps fetch codes to safe messages without internal details', () => {
    expect(describeFetchError('blocked-address')).toContain('blocked');
    expect(describeFetchError('timeout')).toContain('did not respond');
    expect(describeFetchError('too-many-redirects')).toContain('redirected too many');
    expect(describeFetchError('unknown-internal-detail')).toBe('The check failed. Check the URL and try again.');
    expect(describeFetchError('blocked-address')).not.toContain('10.0.0.1');
  });
});
