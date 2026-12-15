'use client';

import { Eye, EyeOff, Printer, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  buildWifiQrSvg,
  validateWifiConfig,
  wifiCardLabels,
  wifiOutputName,
  WIFI_CARD_HIDDEN_LABEL,
  WIFI_CARD_INSTRUCTION,
  WIFI_CARD_NETWORK_LABEL,
  WIFI_CARD_PASSWORD_LABEL,
  WIFI_SECURITY_OPTIONS,
  type WifiConfig,
  type WifiSecurity,
} from './logic';
import { svgToPngBlob } from '../qr-code-generator/logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function WifiQrCardTool() {
  const [ssid, setSsid] = useState('');
  const [password, setPassword] = useState('');
  const [security, setSecurity] = useState<WifiSecurity>('WPA');
  const [hidden, setHidden] = useState(false);
  const [showPasswordInput, setShowPasswordInput] = useState(false);
  const [showCardPassword, setShowCardPassword] = useState(false);
  const [pngBlob, setPngBlob] = useState<Blob | null>(null);
  const [pngError, setPngError] = useState(false);

  const config = useMemo<WifiConfig>(
    () => ({ ssid, password, security, hidden }),
    [ssid, password, security, hidden],
  );
  const validation = useMemo(() => validateWifiConfig(config), [config]);
  const qr = useMemo(() => (ssid.length > 0 ? buildWifiQrSvg(config) : null), [config, ssid]);
  const card = validation.ok ? wifiCardLabels(config, showCardPassword) : null;

  const pngName = useMemo(() => wifiOutputName(ssid, 'png'), [ssid]);
  const svgName = useMemo(() => wifiOutputName(ssid, 'svg'), [ssid]);

  const svgDataUrl = useMemo(
    () => (qr?.ok ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr.svg)}` : null),
    [qr],
  );

  useEffect(() => {
    let cancelled = false;
    setPngError(false);
    setPngBlob(null);
    if (!qr || !qr.ok) return;
    svgToPngBlob(qr.svg, 1024)
      .then((blob) => {
        if (!cancelled) setPngBlob(blob);
      })
      .catch(() => {
        if (!cancelled) setPngError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [qr]);

  const pngFile = useMemo(
    () => (pngBlob ? new File([pngBlob], pngName, { type: 'image/png' }) : null),
    [pngBlob, pngName],
  );
  const payload = validation.ok ? validation.payload : '';
  const isOpen = security === 'nopass';
  const canPrint = Boolean(qr?.ok);

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={payload} label="Copy" />
          <DownloadButton data={pngBlob} filename={pngName} mime="image/png" label="PNG" />
          <ShareButton
            title="Wi-Fi QR card"
            text={validation.ok ? `Join Wi-Fi "${ssid}" — scan the QR card to connect.` : undefined}
            file={pngFile}
            filename={pngName}
            label="Share"
            disabled={!canPrint}
          />
          <Button variant="secondary" onClick={() => window.print()} disabled={!canPrint}>
            <Printer className="size-4" aria-hidden="true" />
            Print
          </Button>
        </>
      }
    >
      <div className="min-w-0 space-y-4 print:hidden">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Network</h2>
          <div className="space-y-4">
            <Field
              label="Network name (SSID)"
              htmlFor="wifi-ssid"
              hint="Exactly as it appears on your router — capital letters and spaces matter."
            >
              <Input
                id="wifi-ssid"
                value={ssid}
                onChange={(event) => setSsid(event.target.value)}
                placeholder="Home Wi-Fi"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                required
              />
            </Field>

            <Field label="Security" htmlFor="wifi-security">
              <Select
                id="wifi-security"
                value={security}
                onChange={(event) => setSecurity(event.target.value as WifiSecurity)}
              >
                {WIFI_SECURITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field
              label="Password"
              htmlFor="wifi-password"
              hint={isOpen ? 'Open networks do not use a password.' : 'Only written into the QR code on this device — never sent anywhere.'}
            >
              <div className="relative">
                <Input
                  id="wifi-password"
                  type={showPasswordInput ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={isOpen}
                  placeholder={isOpen ? 'No password' : 'Network password'}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  className="pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswordInput((visible) => !visible)}
                  aria-label={showPasswordInput ? 'Hide password' : 'Show password'}
                  aria-pressed={showPasswordInput}
                  disabled={isOpen}
                  className="absolute inset-y-0 right-0 inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {showPasswordInput ? (
                    <EyeOff className="size-5" aria-hidden="true" />
                  ) : (
                    <Eye className="size-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </Field>

            <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border bg-background/60 px-3 py-2">
              <label htmlFor="wifi-hidden" className="min-w-0 cursor-pointer">
                <span className="block text-sm font-semibold">Hidden network</span>
                <span className="block text-xs leading-relaxed text-muted-foreground">
                  Turn on if the router does not broadcast its network name.
                </span>
              </label>
              <Switch
                id="wifi-hidden"
                checked={hidden}
                onCheckedChange={setHidden}
                aria-label="Hidden network"
              />
            </div>
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Wi-Fi card"
          actions={
            <DownloadButton
              data={qr?.ok ? qr.svg : null}
              filename={svgName}
              mime="image/svg+xml"
              label="SVG"
              variant="ghost"
              className="print:hidden"
            />
          }
        >
          {!ssid ? (
            <EmptyState>Enter your network name on the left to build a printable Wi-Fi QR card.</EmptyState>
          ) : !validation.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {validation.error}
            </div>
          ) : !qr || !qr.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {qr?.error ?? 'The QR code could not be generated.'}
            </div>
          ) : card ? (
            <div className="space-y-4">
              {validation.warnings.length > 0 ? (
                <div
                  role="status"
                  className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 print:hidden dark:text-amber-200"
                >
                  {validation.warnings.map((warning) => (
                    <p key={warning} className="flex items-start gap-2">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <span>{warning}</span>
                    </p>
                  ))}
                </div>
              ) : null}

              <div className="flex min-h-11 items-center justify-between gap-3 print:hidden">
                <label htmlFor="wifi-card-reveal" className="text-sm font-medium text-foreground">
                  Show password on card
                </label>
                <Switch
                  id="wifi-card-reveal"
                  checked={showCardPassword}
                  onCheckedChange={setShowCardPassword}
                  aria-label="Show password on card"
                />
              </div>

              <div className="print-card mx-auto w-full max-w-sm rounded-xl border border-border bg-white p-5 text-slate-900">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                      {WIFI_CARD_NETWORK_LABEL}
                    </p>
                    <p className="mt-0.5 text-lg leading-snug font-semibold break-words">{card.ssid}</p>
                  </div>
                  <Badge className="bg-slate-100 text-slate-700">{card.security}</Badge>
                </div>

                <div className="mt-4 flex justify-center rounded-xl border border-slate-200 bg-white p-3">
                  {svgDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={svgDataUrl}
                      alt={`Wi-Fi QR code for ${card.ssid}`}
                      width={240}
                      height={240}
                      className="aspect-square w-full max-w-60"
                    />
                  ) : null}
                </div>

                <dl className="mt-4 space-y-1.5 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500">{WIFI_CARD_PASSWORD_LABEL}</dt>
                    <dd className="text-right font-mono font-medium break-all">{card.password}</dd>
                  </div>
                  {card.hidden ? (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-slate-500">{WIFI_CARD_HIDDEN_LABEL}</dt>
                      <dd className="text-right font-medium">Yes</dd>
                    </div>
                  ) : null}
                </dl>

                <p className="mt-4 text-center text-xs text-slate-500">{WIFI_CARD_INSTRUCTION}</p>
              </div>

              {pngError ? (
                <p role="status" className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground print:hidden">
                  <TriangleAlert className="size-3.5" aria-hidden="true" />
                  PNG preview unavailable — SVG download still works.
                </p>
              ) : null}
              <p className="text-center text-xs leading-relaxed text-muted-foreground print:hidden">
                Uses the standard WIFI: QR format. Print at 100% size for the sharpest code.
              </p>
            </div>
          ) : null}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
