import { ShieldCheck } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'ssl-certificate-checker',
  name: 'SSL certificate checker',
  description: 'Inspect the TLS certificate a host presents on port 443: issuer, validity dates, SANs and trust status.',
  category: 'network',
  keywords: ['ssl', 'tls', 'certificate', 'cert', 'https', 'expiry', 'validity', 'issuer', 'san', 'fingerprint', 'chain'],
  icon: ShieldCheck,
  runtime: 'server',
  status: 'stable',
};

export default meta;
