import { KeyRound } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'totp-generator',
  name: 'TOTP / 2FA code generator',
  description: 'Generate time-based one-time passwords from a Base32 secret, with algorithm, digits and period options.',
  category: 'security',
  keywords: ['totp', '2fa', 'otp', 'authenticator', 'one time password', 'mfa', 'hotp'],
  icon: KeyRound,
  runtime: 'client',
  sensitive: true,
  requires: ['secure-context'],
  status: 'stable',
};

export default meta;
