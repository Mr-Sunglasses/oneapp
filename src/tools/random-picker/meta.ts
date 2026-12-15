import { Dices } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'random-picker',
  name: 'Random number, dice and picker',
  description: 'Generate random numbers, roll dice, flip coins or pick a winner from a list using secure randomness.',
  category: 'security',
  keywords: ['random', 'number', 'dice', 'coin', 'flip', 'picker', 'raffle', 'giveaway'],
  icon: Dices,
  runtime: 'client',
  status: 'stable',
};

export default meta;
