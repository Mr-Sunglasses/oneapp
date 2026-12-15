import { Stamp } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'pdf-page-numbers-watermark',
  name: 'PDF page numbers and watermark',
  description:
    'Add page numbers and a text watermark to a PDF on your device. Choose the pages, position and style, then download the stamped file.',
  category: 'pdf',
  keywords: ['pdf', 'page numbers', 'watermark', 'stamp', 'footer', 'brand'],
  icon: Stamp,
  runtime: 'client',
  status: 'stable',
  shareTarget: ['pdf'],
};

export default meta;
