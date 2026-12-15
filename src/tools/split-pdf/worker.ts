/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { PDFDocument } from '@cantoo/pdf-lib';

export type SplitPlanItem = { name: string; pages: number[] };

type SplitResult = { name: string; data: ArrayBuffer };

function copyMetadata(target: PDFDocument, source: PDFDocument): void {
  const copy = (read: () => string | undefined, write: (value: string) => void) => {
    try {
      const value = read();
      if (value) write(value);
    } catch {
      // Malformed metadata must not stop the split.
    }
  };
  copy(() => source.getTitle(), (value) => target.setTitle(value));
  copy(() => source.getAuthor(), (value) => target.setAuthor(value));
  copy(() => source.getSubject(), (value) => target.setSubject(value));
  copy(() => source.getKeywords(), (value) => target.setKeywords([value]));
  copy(() => source.getCreator(), (value) => target.setCreator(value));
  copy(() => source.getProducer(), (value) => target.setProducer(value));
  try {
    const created = source.getCreationDate();
    if (created) target.setCreationDate(created);
  } catch {
    // Ignore unreadable dates.
  }
  try {
    const modified = source.getModificationDate();
    if (modified) target.setModificationDate(modified);
  } catch {
    // Ignore unreadable dates.
  }
}

function applyDefaults(target: PDFDocument, now: Date): void {
  target.setProducer('OneApp');
  target.setCreator('OneApp');
  target.setCreationDate(now);
  target.setModificationDate(now);
}

async function inspect(data: ArrayBuffer): Promise<{ pageCount: number }> {
  const source = await PDFDocument.load(data, { updateMetadata: false });
  const pageCount = source.getPageCount();
  if (pageCount < 1) throw new Error('This PDF has no pages');
  return { pageCount };
}

async function split(
  data: ArrayBuffer,
  plan: SplitPlanItem[],
  keepMetadata: boolean,
  onProgress: (fraction: number) => void,
): Promise<SplitResult[]> {
  if (plan.length === 0) throw new Error('Nothing to split');
  // Encrypted PDFs throw here unless a password is supplied; the UI explains that.
  const source = await PDFDocument.load(data, { updateMetadata: false });
  const sourceCount = source.getPageCount();
  const now = new Date();

  const results: SplitResult[] = [];
  for (let index = 0; index < plan.length; index += 1) {
    const item = plan[index]!;
    const indices = item.pages.map((page) => page - 1);
    if (indices.some((pageIndex) => pageIndex < 0 || pageIndex >= sourceCount)) {
      throw new Error('The page selection does not match this PDF');
    }
    const output = await PDFDocument.create();
    const pages = await output.copyPages(source, indices);
    for (const page of pages) output.addPage(page);
    if (keepMetadata) copyMetadata(output, source);
    else applyDefaults(output, now);
    const bytes = await output.save({ useObjectStreams: true });
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    results.push({ name: item.name, data: buffer });
    onProgress((index + 1) / plan.length);
  }

  return Comlink.transfer(
    results,
    results.map((result) => result.data),
  );
}

Comlink.expose({ inspect, split });
