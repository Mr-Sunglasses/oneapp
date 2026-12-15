/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { PDFDocument } from '@cantoo/pdf-lib';

type MergeInput = { name: string; data: ArrayBuffer };

async function merge(files: MergeInput[], onProgress: (fraction: number) => void): Promise<ArrayBuffer> {
  if (files.length < 2) throw new Error('Select at least two PDF files');
  const output = await PDFDocument.create();
  for (let index = 0; index < files.length; index += 1) {
    const item = files[index]!;
    // Loading fails for encrypted files unless a password is supplied; we refuse those clearly.
    const source = await PDFDocument.load(item.data, { updateMetadata: false });
    const pages = await output.copyPages(source, source.getPageIndices());
    for (const page of pages) output.addPage(page);
    onProgress((index + 1) / files.length);
  }
  const now = new Date();
  output.setTitle('Merged with OneApp');
  output.setProducer('OneApp');
  output.setCreator('OneApp');
  output.setCreationDate(now);
  output.setModificationDate(now);
  const bytes = await output.save({ useObjectStreams: true });
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return Comlink.transfer(buffer, [buffer]);
}

Comlink.expose({ merge });
