import { ScanText } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'ocr',
  name: 'Image to text (OCR)',
  description: 'Extract editable text from photos and screenshots in your browser with a private on-device OCR engine.',
  category: 'text',
  keywords: ['ocr', 'image to text', 'text recognition', 'scan text', 'extract text', 'tesseract'],
  icon: ScanText,
  runtime: 'client',
  status: 'stable',
};

export default meta;
