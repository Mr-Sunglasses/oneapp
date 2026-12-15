import { KeyRound } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'password-generator',
  name: 'Password and passphrase generator',
  description: 'Create strong random passwords or memorable passphrases using your device’s secure random generator.',
  category: 'security',
  keywords: ['password', 'passphrase', 'random', 'generator', 'strong', 'entropy', 'diceware', 'secret'],
  icon: KeyRound,
  runtime: 'client',
  sensitive: true,
  status: 'stable',
};

export default meta;
