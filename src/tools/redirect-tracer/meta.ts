import { Route } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'redirect-tracer',
  name: 'Redirect tracer',
  description: 'Trace every redirect a URL follows, with status codes, resolved targets and the final destination.',
  category: 'network',
  keywords: ['redirect', 'redirect chain', '301', '302', '307', '308', 'location header', 'url trace', 'final url'],
  icon: Route,
  runtime: 'server',
  status: 'stable',
};

export default meta;
