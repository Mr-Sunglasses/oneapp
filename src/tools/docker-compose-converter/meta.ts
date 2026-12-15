import { Container } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'docker-compose-converter',
  name: 'Docker run to Compose',
  description: 'Convert a docker run command into a docker-compose service, including ports, volumes, env, caps and restart policies.',
  category: 'web',
  keywords: ['docker', 'compose', 'docker run', 'yaml', 'container', 'devops', 'convert'],
  icon: Container,
  runtime: 'client',
  status: 'stable',
};

export default meta;
