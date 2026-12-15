import { ScanLine } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'qr-barcode-scanner',
  name: 'QR & barcode scanner',
  description: 'Scan a QR code or barcode with your camera, from an image, or by pasting a picture.',
  category: 'qr',
  keywords: ['scanner', 'scan', 'qr', 'barcode', 'camera', 'ean', 'code128', 'datamatrix'],
  icon: ScanLine,
  runtime: 'client',
  requires: ['secure-context', 'camera'],
  status: 'stable',
  shareTarget: ['image'],
};

export default meta;
