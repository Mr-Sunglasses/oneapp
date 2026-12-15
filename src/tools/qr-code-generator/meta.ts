import { QrCode } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'qr-code-generator',
  name: 'QR code generator',
  description: 'Turn a link, text or contact card into a QR code and share it as PNG or SVG.',
  category: 'qr',
  keywords: ['qr', 'qrcode', 'link to qr', 'url to qr', 'barcode', 'share link', 'contact'],
  icon: QrCode,
  runtime: 'client',
  status: 'stable',
  accepts: (pasted) => (/^https?:\/\/\S+$/i.test(pasted.trim()) ? 1 : 0),
  shareTarget: ['url', 'text'],
};

export default meta;
