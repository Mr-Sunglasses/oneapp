'use client';

import type { QpdfRunner } from 'qpdf-run';
import { Eye, EyeOff, FileLock, LoaderCircle, LockKeyhole, ShieldCheck, TriangleAlert, Unlock } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import meta from './meta';
import {
  buildQpdfInvocation,
  hasPdfHeader,
  outputPdfName,
  qpdfErrorMessage,
  validatePdfFile,
  validateProtectPassword,
  validateUnlockPassword,
  type ProtectMode,
} from './logic';
import { formatBytes } from '@/lib/utils';
import { useShell } from '@/components/shell/ShellContext';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Segmented } from '@/components/ui/segmented';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className="pr-14 font-mono"
      />
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setVisible((current) => !current)}
        disabled={disabled}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute top-0 right-0"
      >
        {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
      </Button>
    </div>
  );
}

type Result = {
  blob: Blob;
  name: string;
  size: number;
  mode: ProtectMode;
};

export default function PdfProtectTool() {
  const { config } = useShell();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ProtectMode>('protect');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const runnerPromiseRef = useRef<Promise<QpdfRunner> | null>(null);
  const selectionRef = useRef(0);
  const runRef = useRef(0);

  useEffect(() => {
    return () => {
      runRef.current += 1;
      const pending = runnerPromiseRef.current;
      runnerPromiseRef.current = null;
      if (pending) void pending.then((runner) => runner.destroy()).catch(() => {});
    };
  }, []);

  const disposeRunner = useCallback(() => {
    const pending = runnerPromiseRef.current;
    runnerPromiseRef.current = null;
    if (pending) void pending.then((runner) => runner.destroy()).catch(() => {});
  }, []);

  const getRunner = useCallback((): Promise<QpdfRunner> => {
    if (!runnerPromiseRef.current) {
      const base = `${window.location.origin}${config.basePath}/qpdf`;
      runnerPromiseRef.current = import('qpdf-run')
        .then(({ createQpdfRunner }) =>
          createQpdfRunner({
            workerUrl: `${base}/worker.js`,
            qpdfJsUrl: `${base}/lib/qpdf.js`,
            wasmUrl: `${base}/lib/qpdf.wasm`,
            timeoutMs: 120_000,
          }),
        )
        .catch((caught: unknown) => {
          runnerPromiseRef.current = null;
          throw caught;
        });
    }
    return runnerPromiseRef.current;
  }, [config.basePath]);

  const onFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    const seq = ++selectionRef.current;
    runRef.current += 1;
    if (busy) {
      setBusy(false);
      disposeRunner();
    }
    setFileError(null);
    setFileWarning(null);
    setError(null);
    setResult(null);

    const check = validatePdfFile(next);
    if (!check.ok) {
      setFile(null);
      setFileError(check.error);
      return;
    }
    try {
      const head = new Uint8Array(await next.slice(0, 1024).arrayBuffer());
      if (seq !== selectionRef.current) return;
      if (!hasPdfHeader(head)) {
        setFile(null);
        setFileError('That file does not look like a PDF (no %PDF header).');
        return;
      }
    } catch {
      if (seq !== selectionRef.current) return;
      setFile(null);
      setFileError('Could not read that file.');
      return;
    }
    setFile(next);
    setFileWarning(check.warning ?? null);
  };

  const changeMode = (next: ProtectMode) => {
    if (next === mode || busy) return;
    selectionRef.current += 1;
    runRef.current += 1;
    setMode(next);
    setPassword('');
    setConfirm('');
    setOwnerPassword('');
    setError(null);
    setResult(null);
  };

  const validation = useMemo(
    () => (mode === 'protect' ? validateProtectPassword(password, confirm, ownerPassword) : validateUnlockPassword(password)),
    [mode, password, confirm, ownerPassword],
  );
  const canRun = Boolean(file) && validation.ok && !busy;
  const showValidationError =
    !validation.ok &&
    !busy &&
    (mode === 'unlock'
      ? password.length > 0
      : confirm.length > 0 || ownerPassword.length > 0 || /[\0\r\n]/.test(password));

  const run = async () => {
    if (!file || busy) return;
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    const requestId = ++runRef.current;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      if (requestId !== runRef.current) return;
      if (!hasPdfHeader(data)) {
        setError('That file does not look like a PDF (no %PDF header).');
        return;
      }
      const invocation = buildQpdfInvocation(
        mode === 'protect' ? { mode, password, ownerPassword } : { mode, password },
      );
      const runner = await getRunner();
      if (requestId !== runRef.current) return;
      const output = await runner.runOne({
        input: data,
        inputName: invocation.inputName,
        outputName: invocation.outputName,
        args: invocation.args,
      });
      if (requestId !== runRef.current) return;
      if (!output || output.byteLength === 0 || !hasPdfHeader(output)) {
        setError('The PDF engine produced an invalid PDF. The source file may be damaged.');
        return;
      }
      const bytes = new Uint8Array(output);
      setResult({
        blob: new Blob([bytes], { type: 'application/pdf' }),
        name: outputPdfName(file.name, mode),
        size: bytes.byteLength,
        mode,
      });
    } catch (caught) {
      if (requestId !== runRef.current) return;
      setError(qpdfErrorMessage(mode, caught));
    } finally {
      if (requestId === runRef.current) setBusy(false);
    }
  };

  const outputFile = useMemo(
    () => (result ? new File([result.blob], result.name, { type: 'application/pdf' }) : null),
    [result],
  );

  const shortPasswordWarning =
    mode === 'protect' && password.length > 0 && validation.ok && validation.warning ? validation.warning : null;

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <DownloadButton
            data={result?.blob ?? null}
            filename={result?.name ?? 'protected.pdf'}
            mime="application/pdf"
            label="Download"
          />
          <ShareButton
            title={result?.mode === 'unlock' ? 'Unlocked PDF' : 'Protected PDF'}
            file={outputFile}
            filename={result?.name}
            label="Share"
          />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">PDF file</h2>
          <FileDropzone
            accept="application/pdf,.pdf"
            onFiles={(files) => void onFiles(files)}
            title={file ? 'Choose a different PDF' : 'Choose a PDF'}
            hint="One PDF up to 50 MB. Encryption and decryption run on this device; files never leave your browser."
            icon={<FileLock className="size-5" />}
            compact
          />
          {file ? (
            <p className="mt-3 flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-sm">
              <FileLock className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-semibold" title={file.name}>{file.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{formatBytes(file.size)}</span>
            </p>
          ) : null}
          {fileWarning ? (
            <p
              role="status"
              className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {fileWarning}
            </p>
          ) : null}
          {fileError ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {fileError}
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="mb-3 text-sm font-bold tracking-wide text-muted-foreground uppercase">Mode</h2>
          <Segmented
            options={[
              { value: 'protect', label: 'Protect' },
              { value: 'unlock', label: 'Unlock' },
            ]}
            value={mode}
            onChange={changeMode}
            ariaLabel="Protection mode"
          />

          <div className="mt-3 space-y-3">
            {mode === 'protect' ? (
              <>
                <Field
                  label="User password"
                  htmlFor="pdf-protect-password"
                  hint="Required. Anyone opening the PDF will need this password."
                >
                  <PasswordInput
                    id="pdf-protect-password"
                    value={password}
                    onChange={(value) => {
                      setPassword(value);
                      setError(null);
                      setResult(null);
                    }}
                    placeholder="Password to protect the PDF"
                    disabled={busy}
                  />
                </Field>
                <Field
                  label="Confirm password"
                  htmlFor="pdf-protect-confirm"
                  hint="Re-enter the same password to confirm."
                >
                  <PasswordInput
                    id="pdf-protect-confirm"
                    value={confirm}
                    onChange={(value) => {
                      setConfirm(value);
                      setError(null);
                      setResult(null);
                    }}
                    placeholder="Type the password again"
                    disabled={busy}
                  />
                </Field>
                <Field
                  label="Owner password (optional)"
                  htmlFor="pdf-protect-owner"
                  hint="Optional. Defaults to the user password. Useful if you want a separate password for changing permissions."
                >
                  <PasswordInput
                    id="pdf-protect-owner"
                    value={ownerPassword}
                    onChange={(value) => {
                      setOwnerPassword(value);
                      setError(null);
                      setResult(null);
                    }}
                    placeholder="Defaults to the user password"
                    disabled={busy}
                  />
                </Field>
                {shortPasswordWarning ? (
                  <p
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-200"
                  >
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    {shortPasswordWarning}
                  </p>
                ) : null}
              </>
            ) : (
              <Field
                label="Password"
                htmlFor="pdf-protect-password"
                hint="Enter the password currently needed to open this PDF."
              >
                <PasswordInput
                  id="pdf-protect-password"
                  value={password}
                  onChange={(value) => {
                    setPassword(value);
                    setError(null);
                    setResult(null);
                  }}
                  placeholder="Current PDF password"
                  disabled={busy}
                />
              </Field>
            )}
          </div>

          {showValidationError && !validation.ok ? (
            <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">
              {validation.error}
            </p>
          ) : null}

          <Button size="wide" className="mt-3 w-full" onClick={() => void run()} disabled={!canRun}>
            {busy ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : mode === 'protect' ? (
              <LockKeyhole className="size-4" aria-hidden="true" />
            ) : (
              <Unlock className="size-4" aria-hidden="true" />
            )}
            {busy ? (mode === 'protect' ? 'Encrypting…' : 'Unlocking…') : mode === 'protect' ? 'Protect PDF' : 'Unlock PDF'}
          </Button>
          {!file && !busy ? (
            <p className="mt-2 text-center text-xs text-muted-foreground">Choose a PDF first.</p>
          ) : null}

          <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Uses 256-bit PDF encryption in a Web Worker on this device. Passwords are never stored, logged or sent
              anywhere. There is no way to recover a forgotten password for a protected PDF.
            </span>
          </p>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel title="Result" actions={result ? <Badge tone="success">Ready</Badge> : null}>
          {error ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {error}
            </div>
          ) : busy ? (
            <div
              role="status"
              className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-sm text-muted-foreground"
            >
              <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden="true" />
              {mode === 'protect' ? 'Encrypting the PDF…' : 'Checking the password and unlocking…'}
            </div>
          ) : !result ? (
            <EmptyState>
              Choose a PDF, pick Protect or Unlock, enter the password, then press the button. The new PDF appears
              here for download or sharing. The original file is never changed.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/8 px-4 py-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                  {result.mode === 'protect' ? (
                    <FileLock className="size-6" aria-hidden="true" />
                  ) : (
                    <Unlock className="size-6" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-base font-bold text-foreground">
                    {result.mode === 'protect' ? 'Your PDF is protected' : 'Your PDF is unlocked'}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground" title={result.name}>{result.name}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatBytes(result.size)} · {result.mode === 'protect' ? '256-bit password protection' : 'no password required'}
                  </p>
                </div>
                <DownloadButton data={result.blob} filename={result.name} mime="application/pdf" variant="default" label="Download PDF" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {result.mode === 'protect'
                  ? 'Keep the password somewhere safe; it cannot be recovered from the protected file. The original PDF was not changed.'
                  : 'Anyone can open the new copy without a password. The original PDF was not changed.'}{' '}
                Everything happens on this device; nothing is uploaded.
              </p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
