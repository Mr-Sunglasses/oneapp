# syntax=docker/dockerfile:1.7
# OneApp production image: three stages, Next.js standalone output, non-root.
# Stage 1: install exact dependencies. Stage 2: build. Stage 3: tiny runtime.

FROM node:26-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
# Node 26 slim images no longer bundle corepack, so install the pinned pnpm directly.
RUN npm install -g pnpm@12.29.0
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# BASE_PATH is a build-time setting only (plan section 8). Use a subdomain instead when possible.
ARG BASE_PATH=""
ENV BASE_PATH=${BASE_PATH} \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:26-slim AS runner
ARG APP_VERSION=1.0.0
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    APP_VERSION=${APP_VERSION}
LABEL org.opencontainers.image.source="https://github.com/Mr-Sunglasses/oneapp" \
      org.opencontainers.image.licenses="MIT AND AGPL-3.0-or-later" \
      org.opencontainers.image.title="OneApp" \
      org.opencontainers.image.description="OneApp: a self-hosted, mobile-first essentials toolbox."
WORKDIR /app
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs \
    && mkdir -p /data /app/.next/cache \
    && chown -R nextjs:nodejs /data /app/.next/cache

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "let b=(process.env.BASE_PATH||'').trim();while(b.endsWith('/'))b=b.slice(0,-1);if(b&&!b.startsWith('/'))b='/'+b;fetch('http://127.0.0.1:'+(process.env.PORT||3000)+b+'/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
