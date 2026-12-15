import { Scaling } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'batch-image-resizer',
  name: 'Batch image resizer',
  description: 'Resize many photos at once to a maximum width and height or a percentage, then download them one by one or together as a ZIP.',
  category: 'images',
  keywords: ['batch', 'image', 'resizer', 'resize', 'photos', 'bulk', 'jpeg', 'webp', 'png', 'zip'],
  icon: Scaling,
  runtime: 'client',
  status: 'stable',
};

export default meta;
