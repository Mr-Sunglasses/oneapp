import { MonitorSmartphone } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'user-agent-parser',
  name: 'User-agent parser',
  description: 'Parse a user-agent string into browser, engine, OS, device and CPU details.',
  category: 'web',
  keywords: ['user agent', 'user-agent', 'ua', 'parser', 'browser', 'device', 'os', 'engine', 'useragent'],
  icon: MonitorSmartphone,
  runtime: 'client',
  status: 'stable',
};

export default meta;
