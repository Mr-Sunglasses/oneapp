import { Landmark } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'loan-calculator',
  name: 'Loan and compound interest calculator',
  description: 'Estimate loan payments, total interest and payoff time with an amortization schedule, or project compound interest.',
  category: 'math',
  keywords: ['loan', 'mortgage', 'amortization', 'interest', 'compound interest', 'savings', 'repayment', 'calculator', 'finance'],
  icon: Landmark,
  runtime: 'client',
  status: 'stable',
};

export default meta;
