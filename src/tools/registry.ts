import type { ToolMeta } from './_types';
import qrCodeGenerator from './qr-code-generator/meta';
import qrBarcodeScanner from './qr-barcode-scanner/meta';
import wordCounter from './word-counter/meta';
import textDiff from './text-diff/meta';
import jsonFormatter from './json-formatter/meta';
import base64Text from './base64-text/meta';
import passwordGenerator from './password-generator/meta';
import uuidGenerator from './uuid-generator/meta';
import hashGenerator from './hash-generator/meta';
import imageConverter from './image-converter/meta';
import mergePdf from './merge-pdf/meta';
import unixTimestampConverter from './unix-timestamp-converter/meta';
import unitConverter from './unit-converter/meta';
import dnsLookup from './dns-lookup/meta';
import discountTaxCalculator from './discount-tax-calculator/meta';
import unitPriceComparison from './unit-price-comparison/meta';
import expenseSplitter from './expense-splitter/meta';
import fileEncrypt from './file-encrypt/meta';
import pdfFormFiller from './pdf-form-filler/meta';
import imageAnnotate from './image-annotate/meta';
import fileTypeHex from './file-type-hex/meta';
import zipTool from './zip-tool/meta';
import audioEditor from './audio-editor/meta';
import videoEditor from './video-editor/meta';
import webcamMicTest from './webcam-mic-test/meta';
import screenRecorder from './screen-recorder/meta';
import voiceRecorder from './voice-recorder/meta';
import fileDrop from './file-drop/meta';
import urlShortener from './url-shortener/meta';
import encryptedPastebin from './encrypted-pastebin/meta';
import currencyConverter from './currency-converter/meta';
import pdfProtect from './pdf-protect/meta';
import ocr from './ocr/meta';
import heicConverter from './heic-converter/meta';
import barcodeGenerator from './barcode-generator/meta';
import wifiQrCard from './wifi-qr-card/meta';
import userAgentParser from './user-agent-parser/meta';
import loanCalculator from './loan-calculator/meta';
import scientificCalculator from './scientific-calculator/meta';
import worldClock from './world-clock/meta';
import timerStopwatch from './timer-stopwatch/meta';
import cssUnitConverter from './css-unit-converter/meta';
import paletteGenerator from './palette-generator/meta';
import certificateDecoder from './certificate-decoder/meta';
import keyGenerator from './key-generator/meta';
import bcryptArgon2 from './bcrypt-argon2/meta';
import textEscapes from './text-escapes/meta';
import emojiPicker from './emoji-picker/meta';
import emailDnsCheck from './email-dns-check/meta';
import whatsMyIp from './whats-my-ip/meta';
import linkPreview from './link-preview/meta';
import redirectTracer from './redirect-tracer/meta';
import httpCheck from './http-check/meta';
import sslCertificateChecker from './ssl-certificate-checker/meta';
import domainLookup from './domain-lookup/meta';
import signPdf from './sign-pdf/meta';
import pdfMetadata from './pdf-metadata/meta';
import pdfPageNumbersWatermark from './pdf-page-numbers-watermark/meta';
import pdfToImages from './pdf-to-images/meta';
import imagesToPdf from './images-to-pdf/meta';
import organizePdf from './organize-pdf/meta';
import splitPdf from './split-pdf/meta';
import svgToImage from './svg-to-image/meta';
import svgOptimizer from './svg-optimizer/meta';
import faviconGenerator from './favicon-generator/meta';
import imageRedactor from './image-redactor/meta';
import exifViewer from './exif-viewer/meta';
import imageCropRotate from './image-crop-rotate/meta';
import batchImageResizer from './batch-image-resizer/meta';
import imageCompressor from './image-compressor/meta';
import cronExplainer from './cron-explainer/meta';
import dateCalculator from './date-calculator/meta';
import timezoneConverter from './timezone-converter/meta';
import codeFormatter from './code-formatter/meta';
import sqlFormatter from './sql-formatter/meta';
import jsonpathTester from './jsonpath-tester/meta';
import jsonToTypescript from './json-to-typescript/meta';
import caseConverter from './case-converter/meta';
import lineTools from './line-tools/meta';
import findReplace from './find-replace/meta';
import loremIpsumGenerator from './lorem-ipsum-generator/meta';
import slugGenerator from './slug-generator/meta';
import hiddenCharacterInspector from './hidden-character-inspector/meta';
import scratchpad from './scratchpad/meta';
import urlEncoder from './url-encoder/meta';
import htmlEntities from './html-entities/meta';
import numberBaseConverter from './number-base-converter/meta';
import colorConverter from './color-converter/meta';
import contrastChecker from './contrast-checker/meta';
import gradientGenerator from './gradient-generator/meta';
import percentageCalculator from './percentage-calculator/meta';
import tipSplitter from './tip-splitter/meta';
import dataSizeCalculator from './data-size-calculator/meta';
import regexTester from './regex-tester/meta';
import dockerComposeConverter from './docker-compose-converter/meta';
import base64File from './base64-file/meta';
import jwtDecoder from './jwt-decoder/meta';
import dataConverter from './data-converter/meta';
import csvJsonConverter from './csv-json-converter/meta';
import passwordStrengthChecker from './password-strength-checker/meta';
import totpGenerator from './totp-generator/meta';
import randomPicker from './random-picker/meta';
import textEncrypt from './text-encrypt/meta';
import markdownEditor from './markdown-editor/meta';
import subnetCalculator from './subnet-calculator/meta';
import metaTagGenerator from './meta-tag-generator/meta';

/**
 * The tool registry. Metadata only: no tool component, worker or heavy
 * library is imported here, so this file is safe for the shell, proxy and
 * tests (plan section 7.3).
 */
export const tools: ToolMeta[] = [
  qrCodeGenerator,
  qrBarcodeScanner,
  wordCounter,
  textDiff,
  jsonFormatter,
  base64Text,
  passwordGenerator,
  uuidGenerator,
  hashGenerator,
  imageConverter,
  mergePdf,
  unixTimestampConverter,
  unitConverter,
  dnsLookup,
  caseConverter,
  lineTools,
  findReplace,
  loremIpsumGenerator,
  slugGenerator,
  hiddenCharacterInspector,
  scratchpad,
  urlEncoder,
  htmlEntities,
  numberBaseConverter,
  colorConverter,
  contrastChecker,
  gradientGenerator,
  percentageCalculator,
  tipSplitter,
  dataSizeCalculator,
  regexTester,
  dockerComposeConverter,
  base64File,
  jwtDecoder,
  dataConverter,
  csvJsonConverter,
  passwordStrengthChecker,
  totpGenerator,
  randomPicker,
  textEncrypt,
  markdownEditor,
  subnetCalculator,
  metaTagGenerator,
  jsonToTypescript,
  jsonpathTester,
  sqlFormatter,
  codeFormatter,
  timezoneConverter,
  dateCalculator,
  cronExplainer,
  imageCompressor,
  batchImageResizer,
  imageCropRotate,
  exifViewer,
  imageRedactor,
  faviconGenerator,
  svgOptimizer,
  svgToImage,
  splitPdf,
  organizePdf,
  imagesToPdf,
  pdfToImages,
  pdfPageNumbersWatermark,
  pdfMetadata,
  signPdf,
  domainLookup,
  sslCertificateChecker,
  httpCheck,
  redirectTracer,
  linkPreview,
  whatsMyIp,
  emailDnsCheck,
  emojiPicker,
  textEscapes,
  bcryptArgon2,
  keyGenerator,
  certificateDecoder,
  paletteGenerator,
  cssUnitConverter,
  timerStopwatch,
  worldClock,
  scientificCalculator,
  loanCalculator,
  userAgentParser,
  wifiQrCard,
  barcodeGenerator,
  heicConverter,
  ocr,
  pdfProtect,
  currencyConverter,
  encryptedPastebin,
  urlShortener,
  fileDrop,
  voiceRecorder,
  screenRecorder,
  webcamMicTest,
  videoEditor,
  audioEditor,
  zipTool,
  fileTypeHex,
  discountTaxCalculator,
  unitPriceComparison,
  expenseSplitter,
  fileEncrypt,
  pdfFormFiller,
  imageAnnotate,
];

export const toolsBySlug: Map<string, ToolMeta> = new Map(tools.map((tool) => [tool.slug, tool]));

export function getToolMeta(slug: string): ToolMeta | undefined {
  return toolsBySlug.get(slug);
}

/** Tools planned and live: 100 from Phases 1–4 plus 6 daily-use tools from Phase 5. */
export const PLANNED_TOOL_COUNT = 106;
