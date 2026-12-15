import { KeyRound } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'key-generator',
  name: 'RSA, ECDSA and Ed25519 key generator',
  description: 'Generate RSA, ECDSA or Ed25519 key pairs in your browser and export PEM and OpenSSH public keys.',
  category: 'security',
  keywords: ['rsa', 'ecdsa', 'ed25519', 'key pair', 'openssh', 'pem', 'spki', 'pkcs8', 'ssh key', 'web crypto'],
  icon: KeyRound,
  runtime: 'client',
  sensitive: true,
  requires: ['secure-context'],
  status: 'stable',
};

export default meta;
