import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getServerConfig, isToolEnabled } from '@/lib/server/config';
import { authRequired, isAuthenticated } from '@/lib/server/auth';
import { tools } from '@/tools/registry';
import { HomeServerView } from '@/components/home/HomeServerView';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const config = getServerConfig();
  if (authRequired(config, 'page')) {
    const signedIn = await isAuthenticated(config, await headers());
    if (!signedIn) redirect('/login?next=/');
  }
  const availableTools = tools.filter((tool) => isToolEnabled(tool, config));
  return <HomeServerView tools={availableTools} basePath={config.basePath} />;
}
