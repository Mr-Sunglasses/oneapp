import { Globe } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'domain-lookup',
  name: 'Domain lookup (RDAP)',
  description: 'Look up a domain’s public registration data through RDAP: status, key dates, registrar and nameservers.',
  category: 'network',
  keywords: ['domain', 'lookup', 'rdap', 'whois', 'registrar', 'registration', 'expiry', 'nameserver', 'owner', 'registry'],
  icon: Globe,
  runtime: 'server',
  status: 'stable',
};

export default meta;
