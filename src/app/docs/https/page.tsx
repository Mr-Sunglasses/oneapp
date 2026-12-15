import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Lock, ShieldCheck, TriangleAlert } from 'lucide-react';

export const metadata: Metadata = { title: 'HTTPS setup' };

function Code({ title, children }: { title: string; children: string }) {
  return (
    <figure className="min-w-0 overflow-hidden rounded-2xl border border-border bg-slate-950 text-slate-100">
      <figcaption className="border-b border-white/10 px-4 py-2 text-xs font-semibold tracking-wide text-slate-300 uppercase">{title}</figcaption>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed">
        <code>{children}</code>
      </pre>
    </figure>
  );
}

export default function HttpsDocsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-12 sm:px-6 lg:px-8 lg:pt-8">
      <Link
        href="/"
        className="-ml-2 mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring outline-none"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Home
      </Link>
      <header className="mb-6">
        <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Lock className="size-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">HTTPS setup</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
          HTTPS is effectively required for OneApp on a phone. Without a secure context the browser disables the camera, microphone, clipboard
          read, Web Crypto and service-worker offline mode — and an installed web app cannot be added at all.
        </p>
      </header>

      <div className="space-y-5">
        <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
            <TriangleAlert className="size-4" aria-hidden="true" />
            What breaks on plain HTTP
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-amber-900/90 dark:text-amber-100/90">
            <li>QR &amp; barcode camera scanning, voice recorder, webcam test, image capture.</li>
            <li>Text encrypt/decrypt and key generation (Web Crypto requires a secure context).</li>
            <li>One-tap clipboard paste; long-press paste still works.</li>
            <li>Install to home screen, offline cache and Web Share on some browsers.</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold tracking-tight">Recommended: a reverse proxy with automatic certificates</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Run OneApp on the Docker network and let Caddy, nginx or Traefik terminate TLS on ports 80/443. Point a DNS name at the server, then
            open OneApp through that HTTPS name. A subdomain is recommended over a sub-path.
          </p>
          <Code title="Caddyfile">{`oneapp.example.com {
  encode zstd gzip
  reverse_proxy oneapp:3000
}`}</Code>
          <Code title="docker-compose.yml (Caddy + OneApp)">{`services:
  oneapp:
    image: ghcr.io/OWNER/NAME:1
    environment:
      SERVER_TOOLS: "on"
      TRUST_PROXY_HOPS: "1"
    expose: ["3000"]
    volumes: ["oneapp-data:/data"]
    read_only: true
    tmpfs: ["/tmp", "/app/.next/cache"]
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]

  caddy:
    image: caddy:2
    ports: ["80:80", "443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data
      - caddy-config:/config
    depends_on: [oneapp]

volumes:
  oneapp-data: {}
  caddy-data: {}
  caddy-config: {}`}</Code>
          <Code title="nginx (TLS terminated by Certbot or your upstream)">{`server {
  listen 443 ssl http2;
  server_name oneapp.example.com;
  ssl_certificate     /etc/letsencrypt/live/oneapp.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/oneapp.example.com/privkey.pem;

  location / {
    proxy_pass http://oneapp:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
  }
}`}</Code>
          <Code title="Traefik labels on the OneApp service">{`labels:
  - traefik.enable=true
  - traefik.http.routers.oneapp.rule=Host(\`oneapp.example.com\`)
  - traefik.http.routers.oneapp.entrypoints=websecure
  - traefik.http.routers.oneapp.tls.certresolver=letsencrypt
  - traefik.http.services.oneapp.loadbalancer.server.port=3000`}</Code>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Set <code className="rounded bg-muted px-1.5 py-0.5 text-[13px]">TRUST_PROXY_HOPS</code> to the number of proxies in front of OneApp
            (usually <code className="rounded bg-muted px-1.5 py-0.5 text-[13px]">1</code>) so rate limiting sees the real client IP.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold tracking-tight">Home network without a public domain</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>
              <strong className="font-semibold text-foreground">Tailscale:</strong> access OneApp through its MagicDNS name with{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 text-[13px]">tailscale serve</code>, which provides a trusted HTTPS certificate on your
              tailnet. Install Tailscale on the phone as well.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Local certificates:</strong> use Caddy&apos;s internal CA or{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 text-[13px]">mkcert</code> and trust the root certificate on each phone. A self-signed
              certificate that is not trusted does not make the context secure.
            </li>
            <li>
              <strong className="font-semibold text-foreground">LAN IP with HTTP:</strong> browser tools that do not need a secure context still work.
              Camera, clipboard paste, crypto and offline will stay unavailable, and the relevant tools show a notice.
            </li>
          </ul>
        </section>

        <section className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-200">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Check after setup
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-emerald-900/85 dark:text-emerald-100/85">
            Open the QR code generator from the home search (paste a link to get a QR shortcut) or the QR &amp; barcode scanner from the All tools
            list, and allow the camera when prompted. Capability-gated tools show a notice if the browser still treats the page as insecure. On a phone,
            use the browser&apos;s Install app / Add to Home Screen action; an installed OneApp opens in its own standalone window. The Theme button in
            the bottom tabs (or desktop sidebar) cycles System, Light and Dark.
          </p>
        </section>
      </div>
    </div>
  );
}
