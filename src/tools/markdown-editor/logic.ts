import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { checkTextInputSize, MAX_MARKDOWN_BYTES } from '@/lib/input-caps';

export { MAX_MARKDOWN_BYTES };

export type MarkdownInputValidation = { ok: true } | { ok: false; error: string };

export function validateMarkdownInput(markdown: string): MarkdownInputValidation {
  const check = checkTextInputSize(markdown, MAX_MARKDOWN_BYTES, 'This Markdown');
  return check.ok ? { ok: true } : { ok: false, error: check.error };
}

export function renderMarkdown(markdown: string): { html: string; safe: boolean } {
  // Never run marked/DOMPurify on an oversized paste.
  if (!validateMarkdownInput(markdown).ok) return { html: '', safe: false };
  // Without a DOM we cannot run DOMPurify, so never return unsanitised HTML.
  if (typeof window === 'undefined') return { html: '', safe: false };
  const raw = marked.parse(markdown, { async: false, gfm: true, breaks: true }) as string;
  return { html: DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } }), safe: true };
}

export function previewDocument(bodyHtml: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    :root{color-scheme:light dark}body{margin:0;padding:16px;font-family:system-ui,-apple-system,sans-serif;line-height:1.6;color:#1f2937;background:#fff;overflow-wrap:anywhere}
    h1,h2,h3{line-height:1.25;margin:1.2em 0 .5em}h1{font-size:1.7em;border-bottom:1px solid #e5e7eb;padding-bottom:.25em}h2{font-size:1.35em}
    code{background:#f1f5f9;padding:.12em .35em;border-radius:5px;font-size:.9em}pre{background:#0f172a;color:#e2e8f0;padding:12px;border-radius:10px;overflow:auto}pre code{background:transparent;padding:0;color:inherit}
    blockquote{border-left:4px solid #c7d2fe;margin:0;padding:.2em 1em;color:#475569}a{color:#4f46e5}table{border-collapse:collapse;width:100%}th,td{border:1px solid #e5e7eb;padding:6px 8px;text-align:left}img{max-width:100%}hr{border:0;border-top:1px solid #e5e7eb}
    @media(prefers-color-scheme:dark){body{color:#e2e8f0;background:#111827}h1{border-color:#374151}code{background:#1f2937}blockquote{color:#94a3b8}th,td{border-color:#374151}a{color:#a5b4fc}}
  </style></head><body>${bodyHtml}</body></html>`;
}
