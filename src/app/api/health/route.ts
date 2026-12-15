import { NextResponse } from 'next/server';
import { getServerConfig } from '@/lib/server/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  const config = getServerConfig();
  return NextResponse.json({
    ok: true,
    name: config.appName,
    version: config.version,
    serverTools: config.serverTools,
  });
}
