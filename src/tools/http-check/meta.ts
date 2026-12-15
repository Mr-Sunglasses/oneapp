import { Activity } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'http-check',
  name: 'HTTP check',
  description: "Check a URL's HTTP status code, response time, redirects and response headers as seen from this server.",
  category: 'network',
  keywords: ['http', 'status code', 'response headers', 'url check', 'server', 'redirect', 'latency', 'head request'],
  icon: Activity,
  runtime: 'server',
  status: 'stable',
};

export default meta;
