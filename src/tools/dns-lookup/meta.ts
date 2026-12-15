import { Network } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'dns-lookup',
  name: 'DNS lookup',
  description: 'Look up A, AAAA, MX, TXT, NS, CNAME, SOA, CAA and SRV records for a domain, with clear errors per record type.',
  category: 'network',
  keywords: ['dns', 'lookup', 'mx', 'txt', 'spf', 'nameserver', 'ns', 'cname', 'aaaa', 'soa', 'caa', 'srv', 'domain records', 'dig'],
  icon: Network,
  runtime: 'server',
  status: 'stable',
};

export default meta;
