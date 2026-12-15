import { Crop } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'image-crop-rotate',
  name: 'Crop, rotate and flip images',
  description: 'Crop, rotate and flip a photo with touch-friendly controls, then export it as a PNG or JPEG — all on your device.',
  category: 'images',
  keywords: ['image', 'crop', 'rotate', 'flip', 'mirror', 'trim', 'aspect', 'photo', 'png', 'jpeg'],
  icon: Crop,
  runtime: 'client',
  status: 'stable',
};

export default meta;
