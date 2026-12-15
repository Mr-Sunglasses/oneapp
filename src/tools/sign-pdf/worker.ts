/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { EncryptedPDFError, PDFDocument } from '@cantoo/pdf-lib';
import { signaturePlacement, type SignaturePosition } from './logic';

type SignOptions = {
  pageNumbers: number[];
  widthPercent: number;
  position: SignaturePosition;
};

const ENCRYPTED_MESSAGE = 'This PDF is password-protected. Unlock it first, then try again.';
const INVALID_MESSAGE = 'This file is not a valid PDF or is damaged.';

async function load(data: ArrayBuffer): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(data, { updateMetadata: false });
  } catch (error) {
    if (error instanceof EncryptedPDFError || (error instanceof Error && /encrypt|password/i.test(error.message))) {
      throw new Error(ENCRYPTED_MESSAGE);
    }
    throw new Error(INVALID_MESSAGE);
  }
}

async function inspect(data: ArrayBuffer): Promise<{ pageCount: number }> {
  const document = await load(data);
  return { pageCount: document.getPageCount() };
}

async function sign(data: ArrayBuffer, pngData: ArrayBuffer, options: SignOptions): Promise<ArrayBuffer> {
  const document = await load(data);
  const pageCount = document.getPageCount();
  const selected = options.pageNumbers.filter((number) => number >= 1 && number <= pageCount);
  if (selected.length === 0) throw new Error('Select at least one page.');

  const image = await document.embedPng(pngData);

  for (const pageNumber of selected) {
    const page = document.getPage(pageNumber - 1);
    const { width, height } = page.getSize();
    const placement = signaturePlacement({
      pageWidth: width,
      pageHeight: height,
      imageWidth: image.width,
      imageHeight: image.height,
      widthPercent: options.widthPercent,
      position: options.position,
    });
    page.drawImage(image, {
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
    });
  }

  const now = new Date();
  document.setTitle('Signed with OneApp');
  document.setProducer('OneApp');
  document.setCreator('OneApp');
  document.setCreationDate(now);
  document.setModificationDate(now);
  const bytes = await document.save({ useObjectStreams: true });
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return Comlink.transfer(buffer, [buffer]);
}

Comlink.expose({ inspect, sign });
