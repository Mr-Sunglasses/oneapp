import { PencilLine } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'image-annotate',
  name: 'Image markup',
  description: 'Draw arrows, boxes, highlights, numbered steps and text on a screenshot or photo, then save or share it.',
  category: 'images',
  keywords: ['annotate', 'markup', 'draw', 'arrow', 'highlight', 'screenshot', 'text on image', 'circle', 'mark up', 'pen', 'steps'],
  icon: PencilLine,
  runtime: 'client',
  status: 'stable',
  shareTarget: ['image'],
};

export default meta;
