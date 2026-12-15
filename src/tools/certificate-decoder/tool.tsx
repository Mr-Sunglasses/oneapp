'use client';

import { AlertTriangle, FileSearch, LoaderCircle, ShieldCheck, ShieldX, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import meta from './meta';
import { SAMPLE_CERTIFICATE_PEM } from './fixtures';
import {
  decodeCertificateInput,
  formatUtcDateTime,
  type CertificateDetails,
  type CsrDetails,
  type DecodedDetails,
} from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';

function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
      <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: Array<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="min-w-0 divide-y divide-border overflow-hidden rounded-lg border border-border">
      {rows.map((row, index) => (
        <div key={`${row.label}-${index}`} className="grid min-w-0 gap-0.5 px-3 py-2 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
          <dt className="text-xs font-semibold text-muted-foreground">{row.label}</dt>
          <dd className="min-w-0 text-sm leading-relaxed break-words">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function TagList({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item, index) => (
        <Badge key={`${item}-${index}`} tone="neutral" className="max-w-full whitespace-normal break-all">
          {item}
        </Badge>
      ))}
    </div>
  );
}

function SanList({ sans }: { sans: DecodedDetails['sans'] }) {
  if (sans.length === 0) return <p className="text-sm text-muted-foreground">No Subject Alternative Name entries.</p>;
  return (
    <div className="space-y-1.5">
      {sans.map((san, index) => (
        <div key={`${san.type}-${san.value}-${index}`} className="flex min-w-0 flex-wrap items-baseline gap-1.5">
          <Badge tone="info">{san.type}</Badge>
          <code className="min-w-0 font-mono text-xs break-all text-foreground select-all">{san.value}</code>
        </div>
      ))}
    </div>
  );
}

function validityText(validity: CertificateDetails['validity']): string {
  if (validity.status === 'expired') return `Expired ${Math.abs(validity.daysRemaining)} day${Math.abs(validity.daysRemaining) === 1 ? '' : 's'} ago`;
  if (validity.status === 'not-yet-valid') return `Starts in ${validity.daysRemaining} day${validity.daysRemaining === 1 ? '' : 's'}`;
  if (validity.daysRemaining === 0) return 'Expires today';
  return `Expires in ${validity.daysRemaining} day${validity.daysRemaining === 1 ? '' : 's'}`;
}

function ValidityBadge({ validity }: { validity: CertificateDetails['validity'] }) {
  if (validity.status === 'expired') return <Badge tone="danger">Expired</Badge>;
  if (validity.status === 'not-yet-valid') return <Badge tone="warning">Not yet valid</Badge>;
  return <Badge tone="success">Valid</Badge>;
}

function CertificateSections({ details }: { details: CertificateDetails }) {
  return (
    <>
      <Section title="Validity" actions={<ValidityBadge validity={details.validity} />}>
        <Rows
          rows={[
            { label: 'Not before', value: formatUtcDateTime(details.notBefore) },
            { label: 'Not after', value: formatUtcDateTime(details.notAfter) },
            { label: 'Status', value: validityText(details.validity) },
          ]}
        />
      </Section>

      <Section title="Identity">
        <Rows
          rows={[
            { label: 'Subject', value: <span className="break-all">{details.subject || '—'}</span> },
            { label: 'Issuer', value: <span className="break-all">{details.issuer || '—'}</span> },
            { label: 'Serial (hex)', value: <code className="font-mono text-xs break-all select-all">{details.serialNumber.hex || '—'}</code> },
            { label: 'Serial (decimal)', value: <code className="font-mono text-xs break-all select-all">{details.serialNumber.decimal || '—'}</code> },
            { label: 'Version', value: details.version },
            { label: 'Self-signed', value: details.selfSigned ? 'Yes' : 'No' },
          ]}
        />
      </Section>

      <Section title="Public key and signature">
        <Rows
          rows={[
            {
              label: 'Public key',
              value: `${details.publicKey.algorithm}${details.publicKey.size ? ` · ${details.publicKey.size}` : ''}`,
            },
            { label: 'Signature', value: details.signatureAlgorithm },
            {
              label: 'Signature check',
              value:
                details.selfSigned && details.signatureValid === true ? (
                  <Badge tone="success">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    Self-signature valid
                  </Badge>
                ) : details.selfSigned && details.signatureValid === false ? (
                  <Badge tone="danger">
                    <ShieldX className="size-3.5" aria-hidden="true" />
                    Self-signature invalid
                  </Badge>
                ) : details.selfSigned ? (
                  <span className="text-muted-foreground">Not verified (Web Crypto or algorithm unavailable)</span>
                ) : (
                  <span className="text-muted-foreground">Not checked — the issuer’s public key is needed</span>
                ),
            },
          ]}
        />
      </Section>

      <Section title="Subject alternative names">
        <SanList sans={details.sans} />
      </Section>

      <Section title="Usage and constraints">
        <div className="space-y-3">
          <div>
            <p className="mb-1 text-xs font-semibold text-muted-foreground">Key usage</p>
            <TagList items={details.keyUsage} empty="Not specified" />
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold text-muted-foreground">Extended key usage</p>
            <TagList items={details.extendedKeyUsage} empty="Not specified" />
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold text-muted-foreground">Basic constraints</p>
            {details.basicConstraints ? (
              <p className="text-sm">
                {details.basicConstraints.ca ? 'Certificate authority' : 'End entity (not a CA)'}
                {details.basicConstraints.pathLength !== null ? ` · path length ${details.basicConstraints.pathLength}` : ''}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">Not specified</p>
            )}
          </div>
          {details.subjectKeyIdentifier || details.authorityKeyIdentifier ? (
            <Rows
              rows={[
                ...(details.subjectKeyIdentifier ? [{ label: 'Subject key ID', value: <code className="font-mono text-xs break-all select-all">{details.subjectKeyIdentifier}</code> }] : []),
                ...(details.authorityKeyIdentifier ? [{ label: 'Authority key ID', value: <code className="font-mono text-xs break-all select-all">{details.authorityKeyIdentifier}</code> }] : []),
              ]}
            />
          ) : null}
        </div>
      </Section>

      <Section title="Fingerprints">
        <Rows
          rows={[
            { label: 'SHA-256', value: <code className="font-mono text-xs leading-relaxed break-all select-all">{details.fingerprints.sha256 ?? 'Unavailable — Web Crypto needs HTTPS'}</code> },
            { label: 'SHA-1', value: <code className="font-mono text-xs leading-relaxed break-all select-all">{details.fingerprints.sha1 ?? 'Unavailable — Web Crypto needs HTTPS'}</code> },
          ]}
        />
      </Section>
    </>
  );
}

function CsrSections({ details }: { details: CsrDetails }) {
  return (
    <>
      <Section title="Request">
        <Rows
          rows={[
            { label: 'Subject', value: <span className="break-all">{details.subject || '—'}</span> },
            {
              label: 'Public key',
              value: `${details.publicKey.algorithm}${details.publicKey.size ? ` · ${details.publicKey.size}` : ''}`,
            },
            { label: 'Signature', value: details.signatureAlgorithm },
            {
              label: 'Signature check',
              value:
                details.signatureValid === true ? (
                  <Badge tone="success">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                    Request signature valid
                  </Badge>
                ) : details.signatureValid === false ? (
                  <Badge tone="danger">
                    <ShieldX className="size-3.5" aria-hidden="true" />
                    Request signature invalid
                  </Badge>
                ) : (
                  <span className="text-muted-foreground">Not verified (Web Crypto or algorithm unavailable)</span>
                ),
            },
          ]}
        />
      </Section>

      <Section title="Subject alternative names">
        <SanList sans={details.sans} />
      </Section>

      <Section title="Attributes">
        {details.attributes.length === 0 ? (
          <p className="text-sm text-muted-foreground">No attributes in this request.</p>
        ) : (
          <Rows
            rows={details.attributes.map((attribute) => ({
              label: attribute.name,
              value: <code className="font-mono text-xs break-all">{attribute.oid}</code>,
            }))}
          />
        )}
      </Section>

      <Section title="Fingerprints">
        <Rows
          rows={[
            { label: 'SHA-256', value: <code className="font-mono text-xs leading-relaxed break-all select-all">{details.fingerprints.sha256 ?? 'Unavailable — Web Crypto needs HTTPS'}</code> },
            { label: 'SHA-1', value: <code className="font-mono text-xs leading-relaxed break-all select-all">{details.fingerprints.sha1 ?? 'Unavailable — Web Crypto needs HTTPS'}</code> },
          ]}
        />
      </Section>
    </>
  );
}

export default function CertificateDecoderTool() {
  const [input, setInput] = useState('');
  const [details, setDetails] = useState<DecodedDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const requestRef = useRef(0);

  const json = useMemo(() => (details ? JSON.stringify(details, null, 2) : ''), [details]);
  const title = details?.kind === 'csr' ? 'Certificate request' : 'Certificate';

  const decode = async (value: string = input) => {
    const request = ++requestRef.current;
    setBusy(true);
    setError(null);
    setDetails(null);
    try {
      const result = await decodeCertificateInput(value);
      if (request !== requestRef.current) return;
      if (result.ok) setDetails(result.details);
      else setError(result.error);
    } catch {
      if (request === requestRef.current) setError('Could not decode that input. Check that the PEM block is complete and unmodified.');
    } finally {
      if (request === requestRef.current) setBusy(false);
    }
  };

  const loadExample = () => {
    setInput(SAMPLE_CERTIFICATE_PEM);
    void decode(SAMPLE_CERTIFICATE_PEM);
  };

  const clear = () => {
    requestRef.current += 1;
    setBusy(false);
    setInput('');
    setDetails(null);
    setError(null);
  };

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={json} label="Copy JSON" disabled={!details} />
          <DownloadButton data={details ? json : null} filename={details?.kind === 'csr' ? 'certificate-request.json' : 'certificate.json'} mime="application/json;charset=utf-8" label="Download JSON" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">PEM input</h2>
          <Field
            label="Certificate or CSR"
            htmlFor="certificate-input"
            hint="Paste a PEM certificate or PKCS#10 request, or a Base64/hex DER blob. Decoding happens on this device; nothing is uploaded or saved."
          >
            <Textarea
              id="certificate-input"
              value={input}
              onChange={(event) => {
                requestRef.current += 1;
                setBusy(false);
                setInput(event.target.value);
                setDetails(null);
                setError(null);
              }}
              placeholder={'-----BEGIN CERTIFICATE-----\n…\n-----END CERTIFICATE-----'}
              rows={9}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="min-h-44 font-mono text-xs sm:text-sm"
            />
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            <PasteButton onPaste={(value) => { requestRef.current += 1; setBusy(false); setInput(value); setDetails(null); setError(null); }} label="Paste PEM" />
            <Button variant="outline" onClick={loadExample}>
              <FileSearch className="size-4" aria-hidden="true" />
              Load example
            </Button>
            <Button variant="ghost" onClick={clear} disabled={!input && !details}>
              <Trash2 className="size-4" aria-hidden="true" />
              Clear
            </Button>
          </div>
          <Button className="mt-3 w-full" size="wide" onClick={() => void decode()} disabled={busy || input.trim().length === 0}>
            {busy ? (
              <>
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                Decoding…
              </>
            ) : (
              'Decode'
            )}
          </Button>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title={details ? `${title} details` : 'Decoded fields'}
          actions={
            details ? (
              <Badge tone={details.kind === 'csr' ? 'info' : 'primary'}>{details.kind === 'csr' ? 'CSR' : 'X.509 certificate'}</Badge>
            ) : null
          }
        >
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              <span className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {error}
              </span>
            </div>
          ) : busy ? (
            <div className="flex min-h-36 items-center justify-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Parsing locally…
            </div>
          ) : !details ? (
            <EmptyState>Paste a certificate or CSR and press Decode. Try Load example to see the fields.</EmptyState>
          ) : (
            <div className="space-y-3">
              {details.kind === 'certificate' ? <CertificateSections details={details} /> : <CsrSections details={details} />}
              <p className="text-xs leading-relaxed text-muted-foreground">
                Parsed with @peculiar/x509 in this tab. Fingerprints are computed with Web Crypto. Certificates are public, but a CSR can contain internal names — do not paste private keys here.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
