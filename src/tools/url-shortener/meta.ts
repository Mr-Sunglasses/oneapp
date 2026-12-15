import { Link2 } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'url-shortener',
  name: 'URL shortener',
  description: 'Turn a long web link into a short link that redirects for a limited time and expires automatically.',
  category: 'sharing',
  keywords: ['url', 'shortener', 'short link', 'link', 'share', 'redirect', 'shorten'],
  icon: Link2,
  runtime: 'server+storage',
  risk: 'abuse',
  status: 'stable',
};

export default meta;
