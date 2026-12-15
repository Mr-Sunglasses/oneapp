import { ShieldCheck } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'jwt-decoder',
  name: 'JWT decoder and verifier',
  description: 'Decode a JSON Web Token and verify HS256, HS384 or HS512 signatures locally with a secret.',
  category: 'encoding',
  keywords: ['jwt', 'json web token', 'decode', 'verify', 'hs256', 'claims', 'bearer'],
  icon: ShieldCheck,
  runtime: 'client',
  sensitive: true,
  status: 'stable',
};

export default meta;
