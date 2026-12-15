import { afterEach, describe, expect, it, vi } from 'vitest';
import { previewDocument, renderMarkdown } from './logic';

vi.mock('dompurify', () => ({
  default: {
    sanitize: (html: string) =>
      html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+="[^"]*"/gi, ''),
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('markdown renderer', () => {
  it('returns a safe empty fallback when no DOM is available', () => {
    const result = renderMarkdown('# Title\n\n<script>alert(1)</script>');
    expect(result).toEqual({ html: '', safe: false });
  });

  it('renders headings, emphasis and lists in the browser', () => {
    vi.stubGlobal('window', {});
    const result = renderMarkdown('# Title\n\nSome **bold** and *italic* text.\n\n- one\n- two');
    expect(result.safe).toBe(true);
    expect(result.html).toContain('<h1>Title</h1>');
    expect(result.html).toContain('<strong>bold</strong>');
    expect(result.html).toContain('<li>one</li>');
  });

  it('supports GFM tables and fenced code', () => {
    vi.stubGlobal('window', {});
    const result = renderMarkdown('| A | B |\n|---|---|\n| 1 | 2 |\n\n```js\nconst x = 1;\n```');
    expect(result.safe).toBe(true);
    expect(result.html).toContain('<table>');
    expect(result.html).toContain('<code class="language-js">');
    expect(result.html).not.toContain('<script>');
  });

  it('sanitises raw HTML in browser renders', () => {
    vi.stubGlobal('window', {});
    const result = renderMarkdown('hello <script>alert(1)</script><img src="x" onerror="alert(1)">');
    expect(result.safe).toBe(true);
    expect(result.html).not.toContain('<script>');
    expect(result.html).not.toContain('onerror=');
  });

  it('wraps output in a sandbox-friendly document', () => {
    const doc = previewDocument('<p>Hello</p>');
    expect(doc).toContain('<!doctype html>');
    expect(doc).toContain('<p>Hello</p>');
    expect(doc).toContain('prefers-color-scheme:dark');
    expect(() => previewDocument('')).not.toThrow();
  });
});
