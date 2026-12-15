export type PdfFileLike = { name: string; type: string; size: number };

export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024;
export const LARGE_PDF_BYTES = 20 * 1024 * 1024;
/** 1 Jan 1970 in UTC: a common neutral value when dates must not reveal anything. */
export const STRIP_DATE = new Date(0);

export function validatePdfFile(file: PdfFileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksPdf) return { ok: false, error: `${file.name} is not a PDF file.` };
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_PDF_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 50 MB.` };
  if (file.size > LARGE_PDF_BYTES) {
    return { ok: true, warning: `${file.name} is large; reading its metadata may take a moment on a phone.` };
  }
  return { ok: true };
}

export type MetadataFields = {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
};

export type FieldKey = keyof MetadataFields;

export const FIELD_DEFINITIONS: Array<{ key: FieldKey; label: string; hint?: string }> = [
  { key: 'title', label: 'Title' },
  { key: 'author', label: 'Author' },
  { key: 'subject', label: 'Subject' },
  { key: 'keywords', label: 'Keywords', hint: 'Separate keywords with commas.' },
  { key: 'creator', label: 'Creator' },
  { key: 'producer', label: 'Producer' },
];

export function emptyMetadataFields(): MetadataFields {
  return { title: '', author: '', subject: '', keywords: '', creator: '', producer: '' };
}

/** Single-line metadata: collapse runs of whitespace and cap the length. */
export function normalizeMetadataValue(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, 500);
}

export function parseKeywords(value: string): string[] {
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const part of value.split(/[,;\n]+/)) {
    const keyword = normalizeMetadataValue(part);
    if (!keyword) continue;
    const key = keyword.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    keywords.push(keyword);
    if (keywords.length >= 100) break;
  }
  return keywords;
}

export function formatKeywords(value: string): string {
  return parseKeywords(value).join(', ');
}

export function normalizeFields(fields: MetadataFields): MetadataFields {
  return {
    title: normalizeMetadataValue(fields.title),
    author: normalizeMetadataValue(fields.author),
    subject: normalizeMetadataValue(fields.subject),
    keywords: formatKeywords(fields.keywords),
    creator: normalizeMetadataValue(fields.creator),
    producer: normalizeMetadataValue(fields.producer),
  };
}

export function hasMetadata(fields: MetadataFields): boolean {
  return FIELD_DEFINITIONS.some(({ key }) => normalizeMetadataValue(fields[key]) !== '');
}

/** Readable, timezone-stable date for the info list. */
export function formatMetadataDate(date: Date | null | undefined): string {
  if (!date || Number.isNaN(date.getTime())) return 'Not set';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

export type MetadataChange = {
  field: FieldKey;
  label: string;
  before: string;
  after: string;
  cleared: boolean;
};

/** Human-readable diff of the fields this tool edits, in display order. */
export function metadataChanges(before: MetadataFields, after: MetadataFields): MetadataChange[] {
  const from = normalizeFields(before);
  const to = normalizeFields(after);
  const changes: MetadataChange[] = [];
  for (const { key, label } of FIELD_DEFINITIONS) {
    if (from[key] === to[key]) continue;
    changes.push({
      field: key,
      label,
      before: from[key] || 'Not set',
      after: to[key] || 'Cleared',
      cleared: to[key] === '',
    });
  }
  return changes;
}

/** What "Strip all metadata" writes: empty info fields plus neutral dates. */
export function stripPlan(): { fields: MetadataFields; creationDate: Date; modificationDate: Date } {
  return { fields: emptyMetadataFields(), creationDate: new Date(STRIP_DATE), modificationDate: new Date(STRIP_DATE) };
}

export function basePdfName(name: string): string {
  const withoutPath = name.split(/[\\/]/).pop() ?? name;
  const withoutExtension = withoutPath.replace(/\.pdf$/i, '');
  const safe = withoutExtension
    .replace(/[^\w .-]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 60);
  return safe || 'document';
}

export function outputPdfName(sourceName: string, stripped: boolean): string {
  return `${basePdfName(sourceName)}-${stripped ? 'metadata-stripped' : 'metadata'}.pdf`;
}
