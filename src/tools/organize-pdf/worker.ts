/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { PDFDocument, degrees } from '@cantoo/pdf-lib';
import { normalizeRotation, validateEntries } from './logic';

export type OrganizePage = { page: number; rotation: number };

function copyMetadata(target: PDFDocument, source: PDFDocument): void {
  const copy = (read: () => string | undefined, write: (value: string) => void) => {
    try {
      const value = read();
      if (value) write(value);
    } catch {
      // Malformed metadata must not stop the export.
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

async function inspect(data: ArrayBuffer): Promise<{ pageCount: number }> {
  const source = await PDFDocument.load(data, { updateMetadata: false });
  const pageCount = source.getPageCount();
  if (pageCount < 1) throw new Error('This PDF has no pages');
  return { pageCount };
}

async function organize(
  data: ArrayBuffer,
  entries: OrganizePage[],
  keepMetadata: boolean,
  onProgress: (fraction: number) => void,
): Promise<ArrayBuffer> {
  const entriesError = validateEntries(entries);
  if (entriesError) throw new Error(entriesError);
  // Encrypted PDFs throw here unless a password is supplied; the UI explains that.
  const source = await PDFDocument.load(data, { updateMetadata: false });
  const sourceCount = source.getPageCount();
  const output = await PDFDocument.create();

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index]!;
    if (!Number.isInteger(entry.page) || entry.page < 1 || entry.page > sourceCount) {
      throw new Error('The page list does not match this PDF');
    }
    const [copied] = await output.copyPages(source, [entry.page - 1]);
    if (!copied) throw new Error('Could not copy a page');
    const existing = copied.getRotation().angle;
    copied.setRotation(degrees(normalizeRotation(existing + entry.rotation)));
    output.addPage(copied);
    onProgress((index + 1) / entries.length);
  }

  if (keepMetadata) {
    copyMetadata(output, source);
  } else {
    const now = new Date();
    output.setProducer('OneApp');
    output.setCreator('OneApp');
    output.setCreationDate(now);
    output.setModificationDate(now);
  }

  const bytes = await output.save({ useObjectStreams: true });
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return Comlink.transfer(buffer, [buffer]);
}

Comlink.expose({ inspect, organize });
