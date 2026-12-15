/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { EncryptedPDFError, PDFDocument, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import {
  MARGIN,
  PAGE_NUMBER_FONT_SIZE,
  WATERMARK_ANGLE,
  WATERMARK_COLORS,
  WATERMARK_FONT_SIZE,
  WATERMARK_OPACITY,
  clampNumber,
  formatPageNumber,
  pageNumberLabels,
  pageNumberPlacement,
  sanitizeWinAnsi,
  watermarkPlacements,
  type PageNumberSettings,
  type WatermarkSettings,
} from './logic';

type StampOptions = {
  pageNumbers: number[];
  numbers: PageNumberSettings;
  watermark: WatermarkSettings;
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

async function stamp(data: ArrayBuffer, options: StampOptions): Promise<ArrayBuffer> {
  const document = await load(data);
  const pageCount = document.getPageCount();
  const selected = options.pageNumbers.filter((number) => number >= 1 && number <= pageCount);
  if (selected.length === 0) throw new Error('Select at least one page.');

  const font = await document.embedFont(StandardFonts.Helvetica);
  const labels = pageNumberLabels(selected.length, options.numbers.startNumber);
  const numberColor = WATERMARK_COLORS.dark;
  const watermarkColor = WATERMARK_COLORS[options.watermark.color] ?? WATERMARK_COLORS.dark;
  const watermarkSize = clampNumber(options.watermark.fontSize, WATERMARK_FONT_SIZE.min, WATERMARK_FONT_SIZE.max, 48);
  const watermarkOpacity = clampNumber(options.watermark.opacity, WATERMARK_OPACITY.min, WATERMARK_OPACITY.max, 0.15);
  const watermarkAngle = clampNumber(options.watermark.angle, WATERMARK_ANGLE.min, WATERMARK_ANGLE.max, -45);
  const watermarkText = sanitizeWinAnsi(options.watermark.text).trim();

  for (let index = 0; index < selected.length; index += 1) {
    const page = document.getPage(selected[index]! - 1);
    const { width, height } = page.getSize();

    if (options.numbers.enabled) {
      const label = labels[index] ?? { number: 1, total: selected.length };
      const text = sanitizeWinAnsi(formatPageNumber(options.numbers.template, label.number, label.total)).trim();
      if (text) {
        const size = clampNumber(options.numbers.fontSize, PAGE_NUMBER_FONT_SIZE.min, PAGE_NUMBER_FONT_SIZE.max, 12);
        const margin = clampNumber(options.numbers.margin, MARGIN.min, MARGIN.max, 24);
        const textWidth = font.widthOfTextAtSize(text, size);
        const { x, y } = pageNumberPlacement({
          pageWidth: width,
          pageHeight: height,
          textWidth,
          fontSize: size,
          margin,
          position: options.numbers.position,
        });
        page.drawText(text, {
          x,
          y,
          size,
          font,
          color: rgb(numberColor.r, numberColor.g, numberColor.b),
        });
      }
    }

    if (options.watermark.enabled && watermarkText) {
      const textWidth = font.widthOfTextAtSize(watermarkText, watermarkSize);
      const placements = watermarkPlacements({
        pageWidth: width,
        pageHeight: height,
        textWidth,
        fontSize: watermarkSize,
        angle: watermarkAngle,
        mode: options.watermark.mode,
      });
      for (const placement of placements) {
        page.drawText(watermarkText, {
          x: placement.x,
          y: placement.y,
          size: watermarkSize,
          font,
          color: rgb(watermarkColor.r, watermarkColor.g, watermarkColor.b),
          opacity: watermarkOpacity,
          rotate: degrees(watermarkAngle),
        });
      }
    }
  }

  const now = new Date();
  document.setTitle('Page numbers and watermark with OneApp');
  document.setProducer('OneApp');
  document.setCreator('OneApp');
  document.setCreationDate(now);
  document.setModificationDate(now);
  const bytes = await document.save({ useObjectStreams: true });
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return Comlink.transfer(buffer, [buffer]);
}

Comlink.expose({ inspect, stamp });
