import { Table2 } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'csv-json-converter',
  name: 'CSV and JSON converter',
  description: 'Convert CSV to a JSON array or JSON objects to CSV, with a table preview of the parsed rows.',
  category: 'data',
  keywords: ['csv', 'json', 'table', 'convert', 'spreadsheet', 'tsv', 'papaparse'],
  icon: Table2,
  runtime: 'client',
  status: 'stable',
};

export default meta;
