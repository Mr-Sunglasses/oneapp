import { Link } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'url-encoder',
  name: 'URL encoder and parser',
  description: 'Encode or decode URL components and inspect a URL’s protocol, host, path, query parameters and fragment.',
  category: 'encoding',
  keywords: ['url', 'uri', 'encode', 'decode', 'percent encoding', 'query string', 'parse'],
  icon: Link,
  runtime: 'client',
  status: 'stable',
};

export default meta;
