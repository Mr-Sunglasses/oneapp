import { Barcode } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'barcode-generator',
  name: 'Barcode generator',
  description: 'Generate EAN-13, EAN-8, UPC-A, Code 128, Code 39, Data Matrix and PDF417 barcodes as PNG or SVG.',
  category: 'qr',
  keywords: ['barcode', 'ean', 'upc', 'code128', 'code39', 'datamatrix', 'pdf417', 'label'],
  icon: Barcode,
  runtime: 'client',
  status: 'stable',
};

export default meta;
