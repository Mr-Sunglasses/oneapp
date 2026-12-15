import { Link2 } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'link-preview',
  name: 'Link preview',
  description: 'Inspect a link’s title, description, Open Graph, Twitter Card, canonical URL and favicon metadata from its HTML.',
  category: 'network',
  keywords: ['link preview', 'open graph', 'og tags', 'twitter card', 'meta description', 'favicon', 'canonical', 'url inspector'],
  icon: Link2,
  runtime: 'server',
  status: 'stable',
};

export default meta;
