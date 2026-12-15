/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { PDFDocument } from '@cantoo/pdf-lib';
import { emptyMetadataFields, stripPlan, type MetadataFields } from './logic';

type MetadataInfo = MetadataFields & {
  pageCount: number;
  creationDate: Date | null;
  modificationDate: Date | null;
};

function readText(read: () => string | undefined): string {
  try {
    return read() ?? '';
  } catch {
    return '';
  }
}

function readDate(read: () => Date | undefined): Date | null {
  try {
    const date = read();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
  } catch {
    return null;
  }
}

async function inspect(data: ArrayBuffer): Promise<MetadataInfo> {
  const document = await PDFDocument.load(data, { updateMetadata: false });
  return {
    pageCount: document.getPageCount(),
    title: readText(() => document.getTitle()),
    author: readText(() => document.getAuthor()),
    subject: readText(() => document.getSubject()),
    keywords: readText(() => document.getKeywords()),
    creator: readText(() => document.getCreator()),
    producer: readText(() => document.getProducer()),
    creationDate: readDate(() => document.getCreationDate()),
    modificationDate: readDate(() => document.getModificationDate()),
  };
}

async function update(data: ArrayBuffer, fields: MetadataFields, stripAll: boolean): Promise<ArrayBuffer> {
  const document = await PDFDocument.load(data, { updateMetadata: false });

  if (stripAll) {
    const plan = stripPlan();
    document.setTitle(plan.fields.title);
    document.setAuthor(plan.fields.author);
    document.setSubject(plan.fields.subject);
    document.setKeywords([]);
    document.setCreator(plan.fields.creator);
    document.setProducer(plan.fields.producer);
    document.setCreationDate(plan.creationDate);
    document.setModificationDate(plan.modificationDate);
  } else {
    const next = { ...emptyMetadataFields(), ...fields };
    document.setTitle(next.title);
    document.setAuthor(next.author);
    document.setSubject(next.subject);
    document.setKeywords(next.keywords ? [next.keywords] : []);
    document.setCreator(next.creator);
    document.setProducer(next.producer);
    // The creation date is left alone; only the modification date is ours.
    document.setModificationDate(new Date());
    try {
      if (!document.getCreationDate()) document.setCreationDate(new Date());
    } catch {
      document.setCreationDate(new Date());
    }
  }

  const bytes = await document.save({ useObjectStreams: true });
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return Comlink.transfer(buffer, [buffer]);
}

Comlink.expose({ inspect, update });
