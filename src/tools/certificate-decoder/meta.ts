import { FileBadge } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'certificate-decoder',
  name: 'X.509 certificate and CSR decoder',
  description: 'Decode a PEM certificate or PKCS#10 request: subject, issuer, validity, SANs, key usage and fingerprints.',
  category: 'security',
  keywords: ['x509', 'certificate', 'csr', 'pem', 'san', 'tls', 'ssl', 'fingerprint', 'public key'],
  icon: FileBadge,
  runtime: 'client',
  requires: ['secure-context'],
  status: 'stable',
};

export default meta;
