import { Fingerprint } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'bcrypt-argon2',
  name: 'Hash and verify with bcrypt or Argon2',
  description: 'Hash a password with bcrypt or Argon2 in a background worker, then verify it against an encoded hash locally.',
  category: 'security',
  keywords: ['bcrypt', 'argon2', 'argon2id', 'password hash', 'verify password', 'phc', 'cost factor', 'password'],
  icon: Fingerprint,
  runtime: 'client',
  sensitive: true,
  status: 'stable',
};

export default meta;
