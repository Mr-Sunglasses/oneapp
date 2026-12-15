import { ScanEye } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'exif-viewer',
  name: 'EXIF viewer and metadata remover',
  description: 'Inspect photo EXIF, camera and GPS metadata, then strip it by re-encoding the image on your device.',
  category: 'images',
  keywords: ['exif', 'metadata', 'gps', 'photo', 'camera', 'privacy', 'strip', 'remove'],
  icon: ScanEye,
  runtime: 'client',
  status: 'stable',
};

export default meta;
