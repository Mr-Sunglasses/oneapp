import { ArrowLeftRight } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'data-converter',
  name: 'JSON, YAML, TOML and XML converter',
  description: 'Convert structured data between JSON, YAML, TOML and XML in your browser.',
  category: 'data',
  keywords: ['json', 'yaml', 'toml', 'xml', 'convert', 'formatter', 'data'],
  icon: ArrowLeftRight,
  runtime: 'client',
  status: 'stable',
};

export default meta;
