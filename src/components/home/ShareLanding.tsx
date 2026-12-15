'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Braces,
  FileText,
  Image as ImageIcon,
  Link2,
  LoaderCircle,
  Pilcrow,
  QrCode,
  TriangleAlert,
  Type,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { analyzePasted, buildPrefillHref } from '@/lib/search';
import { SHARE_QUERY_KEY, isValidShareId, shareFileKind } from '@/lib/share-in';
import { readSharedInput } from '@/lib/client/share-in';
import { formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { Badge } from '@/components/ui/badge';

type ShareLandingProps = {
  sharedUrl: string;
  sharedText: string;
  sharedTitle: string;
  sharedId?: string;
  sharedError?: boolean;
};

type SharedState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  files: File[];
  rejected: string[];
  title: string;
  text: string;
  url: string;
};

const EMPTY_SHARED: SharedState = { status: 'idle', files: [], rejected: [], title: '', text: '', url: '' };

type ShareOption = {
  key: string;
  icon: typeof QrCode;
  label: string;
  description: string;
  href: string;
};

export function ShareLanding({ sharedUrl, sharedText, sharedTitle, sharedId = '', sharedError = false }: ShareLandingProps) {
  const { availableTools, config } = useShell();
  const live = useMemo(() => new Set(availableTools.map((tool) => tool.slug)), [availableTools]);
  const [shared, setShared] = useState<SharedState>(() =>
    sharedId ? { ...EMPTY_SHARED, status: isValidShareId(sharedId) ? 'loading' : 'error' } : EMPTY_SHARED,
  );

  useEffect(() => {
    if (!sharedId) return;
    if (!isValidShareId(sharedId)) {
      setShared({ ...EMPTY_SHARED, status: 'error' });
      return;
    }
    let cancelled = false;
    setShared({ ...EMPTY_SHARED, status: 'loading' });
    readSharedInput(sharedId, config.basePath).then((input) => {
      if (cancelled) return;
      if (!input) {
        setShared({ ...EMPTY_SHARED, status: 'error' });
        return;
      }
      setShared({
        status: 'ready',
        files: input.files,
        rejected: input.rejected,
        title: input.title,
        text: input.text,
        url: input.url,
      });
    }).catch(() => {
      if (!cancelled) setShared({ ...EMPTY_SHARED, status: 'error' });
    });
    return () => {
      cancelled = true;
    };
  }, [sharedId, config.basePath]);

  const loading = Boolean(sharedId) && shared.status === 'loading';
  const loadFailed = shared.status === 'error' || sharedError;

  const effectiveUrl = shared.url || sharedUrl;
  const effectiveText = shared.text || sharedText;
  const effectiveTitle = shared.title || sharedTitle;

  const content = (effectiveUrl || effectiveText || effectiveTitle).trim();
  const textContent = (effectiveText || effectiveUrl || effectiveTitle).trim();
  const analysis = useMemo(() => analyzePasted(content), [content]);
  const isUrl = /^https?:\/\/\S+$/i.test(content);

  const validId = sharedId && isValidShareId(sharedId) ? sharedId : '';
  const imageCount = shared.files.filter((file) => shareFileKind(file) === 'image').length;
  const pdfCount = shared.files.filter((file) => shareFileKind(file) === 'pdf').length;

  const options: ShareOption[] = [];
  if (validId && imageCount > 0 && live.has('image-converter')) {
    options.push({
      key: 'image-converter',
      icon: ImageIcon,
      label: 'Convert the shared image',
      description:
        imageCount > 1
          ? 'Open the image converter with the first shared image loaded. It handles one image at a time.'
          : 'Open the image converter with the shared image loaded.',
      href: `${config.basePath}/t/image-converter?${SHARE_QUERY_KEY}=${encodeURIComponent(validId)}`,
    });
  }
  if (validId && pdfCount > 0 && live.has('merge-pdf')) {
    options.push({
      key: 'merge-pdf',
      icon: FileText,
      label: pdfCount > 1 ? `Merge ${pdfCount} shared PDFs` : 'Open in Merge PDFs',
      description:
        pdfCount > 1
          ? 'Open Merge PDFs with the shared PDFs already in order.'
          : 'Open Merge PDFs with the shared PDF already added.',
      href: `${config.basePath}/t/merge-pdf?${SHARE_QUERY_KEY}=${encodeURIComponent(validId)}`,
    });
  }
  if (isUrl && live.has('qr-code-generator')) {
    options.push({
      key: 'qr-code-generator',
      icon: QrCode,
      label: 'Create a QR code',
      description: 'Turn the shared link into a QR code you can save or send.',
      href: `${config.basePath}${buildPrefillHref('qr-code-generator', content)}`,
    });
  }
  if (textContent && live.has('word-counter')) {
    options.push({
      key: 'word-counter',
      icon: Pilcrow,
      label: 'Count words and characters',
      description: 'See length, reading time and speaking time for the shared text.',
      href: `${config.basePath}${buildPrefillHref('word-counter', textContent)}`,
    });
  }
  if (textContent && live.has('text-diff')) {
    options.push({
      key: 'text-diff',
      icon: Type,
      label: 'Compare text',
      description: 'Open the shared text in the left side of Text diff.',
      href: `${config.basePath}${buildPrefillHref('text-diff', textContent)}`,
    });
  }
  if (analysis.kind === 'json' && live.has('json-formatter')) {
    options.push({
      key: 'json-formatter',
      icon: Braces,
      label: 'Format the JSON',
      description: 'Pretty-print or validate the shared JSON.',
      href: `${config.basePath}${buildPrefillHref('json-formatter', content)}`,
    });
  }
  if ((analysis.kind === 'jwt' || analysis.kind === 'base64') && live.has('base64-text')) {
    options.push({
      key: 'base64-text',
      icon: Link2,
      label: analysis.kind === 'jwt' ? 'Decode the JWT parts' : 'Decode Base64',
      description: 'Open the shared value in the Base64 decoder.',
      href: `${config.basePath}${buildPrefillHref('base64-text', content)}`,
    });
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-5 pb-10 sm:px-6 lg:px-8 lg:pt-8">
      <Badge tone="primary" className="mb-3">
        <ImageIcon className="size-3.5" aria-hidden="true" />
        Shared into OneApp
      </Badge>
      <h1 className="text-2xl font-semibold tracking-tight">What should OneApp do with this?</h1>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        The content was passed from another app. Choose a tool and it will open with the content already filled in.
      </p>

      {loading ? (
        <div
          role="status"
          className="mt-5 flex min-h-40 items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/40 p-5 text-sm text-muted-foreground"
        >
          <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden="true" />
          Loading the shared content…
        </div>
      ) : (
        <>
          {loadFailed ? (
            <div role="alert" className="mt-5 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm leading-relaxed text-destructive">
              The shared content could not be loaded. It may have expired or been cleared — try sharing it again.
            </div>
          ) : null}

          {content ? (
            <div className="mt-5 rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Shared content</p>
              {effectiveTitle && effectiveTitle !== content ? <p className="mt-1 text-sm font-semibold">{effectiveTitle}</p> : null}
              <p className="mt-1 max-h-36 overflow-y-auto font-mono text-sm leading-relaxed break-all whitespace-pre-wrap text-foreground">{content}</p>
              <div className="mt-2">
                <Badge>{analysis.label}</Badge>
              </div>
            </div>
          ) : null}

          {shared.files.length > 0 ? (
            <div className="mt-3 rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Shared files ({shared.files.length})
              </p>
              <ul className="mt-2 space-y-1.5">
                {shared.files.map((file, index) => {
                  const kind = shareFileKind(file);
                  const Icon = kind === 'pdf' ? FileText : ImageIcon;
                  return (
                    <li
                      key={`${file.name}-${index}`}
                      className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background p-2"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold" title={file.name}>{file.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatBytes(file.size)} · {kind === 'pdf' ? 'PDF' : kind === 'image' ? 'Image' : 'File'}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {shared.rejected.length > 0 ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-all">
                Skipped {shared.rejected.length} unsupported or oversized file{shared.rejected.length === 1 ? '' : 's'}:{' '}
                {shared.rejected.slice(0, 5).join(', ')}
                {shared.rejected.length > 5 ? ` and ${shared.rejected.length - 5} more` : ''}
              </span>
            </p>
          ) : null}

          {options.length > 0 ? (
            <div className="mt-5 space-y-2">
              {options.map((option) => {
                const Icon = option.icon;
                return (
                  <a
                    key={option.key}
                    href={option.href}
                    className="flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring outline-none"
                  >
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-foreground">{option.label}</span>
                      <span className="block text-xs leading-relaxed text-muted-foreground">{option.description}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          ) : !loadFailed ? (
            <div className="mt-5 rounded-xl border border-dashed border-border bg-muted/40 p-5 text-sm leading-relaxed text-muted-foreground">
              Nothing usable was shared, or the matching tools are disabled on this instance.
            </div>
          ) : null}
        </>
      )}

      <Link
        href="/"
        className="mt-5 inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-primary hover:bg-primary/8 focus-visible:ring-2 focus-visible:ring-ring outline-none"
      >
        Open OneApp home
      </Link>
    </div>
  );
}
