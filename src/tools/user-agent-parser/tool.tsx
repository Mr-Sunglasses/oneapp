'use client';

import {
  Cog,
  Cpu,
  Eraser,
  Globe,
  MonitorSmartphone,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  formatDevice,
  formatNameVersion,
  formatSummary,
  hasDetectedData,
  MAX_USER_AGENT_LENGTH,
  parseUserAgent,
  SAMPLE_USER_AGENTS,
  toJson,
  type ParsedUserAgent,
} from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

type DetailRow = {
  label: string;
  icon: LucideIcon;
  value: string;
  badge?: string;
  badgeTone?: 'neutral' | 'info';
};

function detailRows(parsed: ParsedUserAgent): DetailRow[] {
  return [
    {
      label: 'Browser',
      icon: Globe,
      value: formatNameVersion(parsed.browser) || 'Not detected',
      badge: parsed.browser.major ? `Major ${parsed.browser.major}` : undefined,
      badgeTone: 'neutral' as const,
    },
    {
      label: 'Engine',
      icon: Cog,
      value: formatNameVersion(parsed.engine) || 'Not detected',
    },
    {
      label: 'Operating system',
      icon: MonitorSmartphone,
      value: formatNameVersion(parsed.os) || 'Not detected',
    },
    {
      label: 'Device',
      icon: Smartphone,
      value: formatDevice(parsed.device) || 'Not detected',
    },
    {
      label: 'CPU architecture',
      icon: Cpu,
      value: parsed.cpu.architecture?.trim() || 'Not detected',
    },
  ];
}

export default function UserAgentParserTool() {
  const prefill = usePastedInput();
  const [raw, setRaw] = useState('');
  const [sampleIndex, setSampleIndex] = useState(0);
  const [exampleLabel, setExampleLabel] = useState<string | null>(null);

  useEffect(() => {
    if (prefill !== null) {
      setRaw(prefill);
      return;
    }
    // Fill with this browser's UA once mounted, without breaking hydration.
    setRaw((current) => current || navigator.userAgent);
  }, [prefill]);

  const debounced = useDebouncedValue(raw, 120);
  const parsed = useMemo(() => (debounced.trim() ? parseUserAgent(debounced) : null), [debounced]);
  const result = parsed?.ok ? parsed.parsed : null;
  const summary = result ? formatSummary(result) : '';
  const json = result ? toJson(result) : '';
  const detected = result ? hasDetectedData(result) : false;

  const loadExample = () => {
    const sample = SAMPLE_USER_AGENTS[sampleIndex % SAMPLE_USER_AGENTS.length];
    if (!sample) return;
    setRaw(sample.ua);
    setExampleLabel(sample.label);
    setSampleIndex((index) => (index + 1) % SAMPLE_USER_AGENTS.length);
  };

  const useMyUa = () => {
    setRaw(navigator.userAgent);
    setExampleLabel(null);
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={summary} label="Copy summary" />
          <DownloadButton data={json || null} filename="user-agent.json" mime="application/json" label="Download JSON" />
          <ShareButton title="User agent details" text={summary || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field
            label="User-agent string"
            htmlFor="user-agent-input"
            hint="Sent by browsers with every request. This browser's string is filled in automatically."
          >
            <Textarea
              id="user-agent-input"
              value={raw}
              onChange={(event) => {
                setRaw(event.target.value);
                setExampleLabel(null);
              }}
              rows={5}
              maxLength={MAX_USER_AGENT_LENGTH}
              placeholder="Mozilla/5.0 (…) AppleWebKit/537.36 …"
              className="font-mono text-base"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </Field>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={useMyUa}>
              <UserRound className="size-4" aria-hidden="true" />
              Use my UA
            </Button>
            <Button variant="outline" onClick={loadExample} title="Load a sample user-agent string">
              <Sparkles className="size-4" aria-hidden="true" />
              Example
            </Button>
            <PasteButton onPaste={(value) => { setRaw(value); setExampleLabel(null); }} />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => { setRaw(''); setExampleLabel(null); }}
              disabled={!raw}
              aria-label="Clear user-agent string"
              title="Clear"
            >
              <Eraser className="size-4" aria-hidden="true" />
            </Button>
          </div>

          {exampleLabel ? (
            <p className="mt-2 text-xs text-muted-foreground">Loaded example: {exampleLabel}</p>
          ) : null}

          <p className="mt-3 flex items-start gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Parsing happens entirely in your browser. User-agent strings can be spoofed, so treat the result as a hint rather than proof of identity.
          </p>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Parsed details"
          actions={<CopyButton value={json} iconOnly label="Copy JSON" variant="ghost" />}
        >
          {!raw.trim() ? (
            <EmptyState>
              Paste a user-agent string, load an example, or tap <span className="font-semibold">Use my UA</span> to inspect this browser.
            </EmptyState>
          ) : !parsed ? (
            <EmptyState>Waiting for input…</EmptyState>
          ) : !parsed.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm break-words text-destructive">
              {parsed.error}
            </div>
          ) : result ? (
            <div className="space-y-3">
              {!detected ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-relaxed text-amber-900 dark:text-amber-200">
                  No browser or device details were detected. Bots, command-line clients and stripped-down user agents often omit them.
                </div>
              ) : null}

              <dl className="grid gap-2 sm:grid-cols-2">
                {detailRows(result).map((row) => {
                  const Icon = row.icon;
                  const known = row.value !== 'Not detected';
                  return (
                    <div key={row.label} className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
                      <dt className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                        {row.label}
                      </dt>
                      <dd className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className={known ? 'text-sm font-semibold break-words text-foreground' : 'text-sm break-words text-muted-foreground'}>
                          {row.value}
                        </span>
                        {row.badge ? (
                          <Badge tone={row.badgeTone ?? 'neutral'} className="max-w-full truncate">
                            {row.badge}
                          </Badge>
                        ) : null}
                      </dd>
                    </div>
                  );
                })}
              </dl>

              <div className="min-w-0">
                <h3 className="mb-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase">Raw user agent</h3>
                <pre
                  role="region"
                  aria-label="Raw user agent"
                  tabIndex={0}
                  className="max-h-40 overflow-auto rounded-xl border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-muted-foreground"
                >
                  {result.ua}
                </pre>
              </div>
            </div>
          ) : null}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
