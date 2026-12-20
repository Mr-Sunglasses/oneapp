import { FilePen } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'pdf-form-filler',
  name: 'Fill PDF forms',
  description: 'Fill in text boxes, checkboxes, dropdowns and radio buttons in a fillable PDF form, then save or lock a copy.',
  category: 'pdf',
  keywords: ['pdf', 'form', 'fill', 'fillable', 'acroform', 'application', 'checkbox', 'flatten', 'tax form', 'type on pdf'],
  icon: FilePen,
  runtime: 'client',
  status: 'stable',
  shareTarget: ['pdf'],
};

export default meta;
