export type PdfFileLike = { name: string; type: string; size: number };

export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024;
export const LARGE_PDF_BYTES = 20 * 1024 * 1024;
/** One-file-per-page on a 500 page PDF would swamp a phone, so cap the output count. */
export const MAX_SPLIT_OUTPUTS = 200;

export function validatePdfFile(file: PdfFileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksPdf) return { ok: false, error: `${file.name} is not a PDF file.` };
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_PDF_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 50 MB.` };
  if (file.size > LARGE_PDF_BYTES) {
    return { ok: true, warning: `${file.name} is large; splitting may take a while and use a lot of memory on a phone.` };
  }
  return { ok: true };
}

export type SplitMode = 'ranges' | 'every' | 'each';

export type SplitOutput = { name: string; pages: number[] };

export type SplitOptions = {
  mode: SplitMode;
  rangesInput: string;
  chunkSize: number;
  pageCount: number;
  sourceName: string;
};

export type PageRangeParse =
  | { ok: true; pages: number[] }
  | { ok: false; error: string };

/**
 * Parse `1-3, 5, 8-10` into page numbers. Duplicates are removed while keeping
 * the order the user typed, because extraction order is a feature here.
 */
export function parsePageRanges(input: string, pageCount: number): PageRangeParse {
  const normalized = input.replace(/[\u2013\u2014]/g, '-').trim();
  if (!normalized) return { ok: false, error: 'Enter at least one page or range, like 1-3, 5.' };
  if (!Number.isInteger(pageCount) || pageCount < 1) return { ok: false, error: 'The PDF has no pages to extract.' };

  const pages: number[] = [];
  const seen = new Set<number>();
  const tokens = normalized.split(',');

  for (const rawToken of tokens) {
    const token = rawToken.trim();
    if (!token) return { ok: false, error: 'There is an empty item in the page list. Remove the extra comma.' };
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);
    if (!match) {
      return { ok: false, error: `"${token}" is not a page number or range like 2-5.` };
    }
    const start = Number(match[1]);
    const end = match[2] === undefined ? start : Number(match[2]);
    if (start < 1 || end < 1) return { ok: false, error: 'Page numbers start at 1.' };
    if (start > pageCount || end > pageCount) {
      return { ok: false, error: `This PDF has ${pageCount} page${pageCount === 1 ? '' : 's'}, so ${start > pageCount ? start : end} is out of range.` };
    }
    if (start > end) return { ok: false, error: `The range ${start}-${end} is backwards. Put the smaller page first.` };
    for (let page = start; page <= end; page += 1) {
      if (!seen.has(page)) {
        seen.add(page);
        pages.push(page);
      }
    }
  }

  if (pages.length === 0) return { ok: false, error: 'No pages were selected.' };
  return { ok: true, pages };
}

/** Split 1..pageCount into consecutive chunks of `chunkSize` pages. */
export function chunkPages(pageCount: number, chunkSize: number): number[][] {
  if (!Number.isInteger(pageCount) || pageCount < 1) return [];
  if (!Number.isInteger(chunkSize) || chunkSize < 1) return [];
  const chunks: number[][] = [];
  for (let start = 1; start <= pageCount; start += chunkSize) {
    const end = Math.min(start + chunkSize - 1, pageCount);
    const chunk: number[] = [];
    for (let page = start; page <= end; page += 1) chunk.push(page);
    chunks.push(chunk);
  }
  return chunks;
}

/** `document.pdf` -> `document`; keeps the name safe for downloads and zips. */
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

/** Compress consecutive pages into `p1-3_p5_p8-10`. */
export function pagesLabel(pages: number[]): string {
  if (pages.length === 0) return 'p0';
  const parts: string[] = [];
  let runStart = pages[0]!;
  let previous = runStart;

  const flush = () => {
    parts.push(runStart === previous ? `p${runStart}` : `p${runStart}-${previous}`);
  };

  for (let index = 1; index < pages.length; index += 1) {
    const page = pages[index]!;
    if (page === previous + 1) {
      previous = page;
      continue;
    }
    flush();
    runStart = page;
    previous = page;
  }
  flush();
  return parts.join('_');
}

export function splitOutputName(sourceName: string, pages: number[]): string {
  const base = basePdfName(sourceName);
  const label = pagesLabel(pages);
  const full = `${base}-${label}.pdf`;
  if (full.length <= 100) return full;
  // Long, non-contiguous selections would otherwise break download filenames.
  const shortLabel = `${label.slice(0, 24).replace(/[-_]$/, '')}-${pages.length}p`;
  return `${base}-${shortLabel}.pdf`;
}

export function zipFileName(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `split-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.zip`;
}

/** Turn the selected mode into the exact list of PDFs the worker should build. */
export function buildSplitPlan(options: SplitOptions): { ok: true; outputs: SplitOutput[] } | { ok: false; error: string } {
  const { mode, pageCount, sourceName } = options;
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    return { ok: false, error: 'The PDF has no pages to split.' };
  }

  let groups: number[][];
  if (mode === 'ranges') {
    const parsed = parsePageRanges(options.rangesInput, pageCount);
    if (!parsed.ok) return parsed;
    groups = [parsed.pages];
  } else if (mode === 'every') {
    if (!Number.isInteger(options.chunkSize) || options.chunkSize < 1) {
      return { ok: false, error: 'Choose how many pages each file should contain.' };
    }
    groups = chunkPages(pageCount, options.chunkSize);
  } else {
    groups = chunkPages(pageCount, 1);
  }

  if (groups.length > MAX_SPLIT_OUTPUTS) {
    return {
      ok: false,
      error: `That would create ${groups.length} files. The limit is ${MAX_SPLIT_OUTPUTS}; choose larger chunks or fewer pages.`,
    };
  }

  return {
    ok: true,
    outputs: groups.map((pages) => ({ pages, name: splitOutputName(sourceName, pages) })),
  };
}
