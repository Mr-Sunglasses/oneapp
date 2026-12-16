import type { MetadataRoute } from 'next';
import { getServerConfig } from '@/lib/server/config';

// Read SEARCH_INDEXING and BASE_PATH at request time so one image can be
// configured at runtime (like every other setting).
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const config = getServerConfig();
  if (!config.searchIndexing) {
    return {
      rules: {
        userAgent: '*',
        disallow: '/',
      },
    };
  }
  return {
    rules: {
      userAgent: '*',
      allow: config.basePath ? `${config.basePath}/` : '/',
    },
  };
}
