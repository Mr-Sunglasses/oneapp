import { ShieldAlert } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'password-strength-checker',
  name: 'Password strength checker',
  description: 'Estimate how hard a password is to guess using zxcvbn, with crack-time estimates and suggestions.',
  category: 'security',
  keywords: ['password strength', 'zxcvbn', 'entropy', 'crack time', 'security', 'weak password'],
  icon: ShieldAlert,
  runtime: 'client',
  sensitive: true,
  status: 'stable',
};

export default meta;
