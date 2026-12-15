import { Link2 } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'slug-generator',
  name: 'Slug generator',
  description: 'Turn a title into a clean URL slug with transliteration, a separator of your choice and a length cap.',
  category: 'text',
  keywords: ['slug', 'url', 'permalink', 'seo', 'transliterate', 'kebab', 'clean url'],
  icon: Link2,
  runtime: 'client',
  status: 'stable',
};

export default meta;
