import { Hash } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'hash-generator',
  name: 'Hash, HMAC and file checksum',
  description: 'Compute MD5, SHA-1, SHA-2, SHA-3 or HMAC digests for text and files in a background worker.',
  category: 'security',
  keywords: ['hash', 'sha256', 'sha1', 'md5', 'sha512', 'sha3', 'hmac', 'checksum', 'checksum file', 'digest', 'verify'],
  icon: Hash,
  runtime: 'client',
  sensitive: true,
  status: 'stable',
};

export default meta;
