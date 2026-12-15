import { MailCheck } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'email-dns-check',
  name: 'Email DNS check (SPF, DKIM, DMARC)',
  description: 'Check a domain’s MX, SPF, DMARC and DKIM DNS records and see what is missing or misconfigured.',
  category: 'network',
  keywords: ['email', 'dns', 'spf', 'dkim', 'dmarc', 'mx', 'mail', 'deliverability', 'authentication', 'txt'],
  icon: MailCheck,
  runtime: 'server',
  status: 'stable',
};

export default meta;
