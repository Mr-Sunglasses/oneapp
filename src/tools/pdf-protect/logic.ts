export type PdfFileLike = { name: string; type: string; size: number };

export const MAX_PDF_FILE_BYTES = 50 * 1024 * 1024;
export const LARGE_PDF_BYTES = 20 * 1024 * 1024;
export const RECOMMENDED_PASSWORD_LENGTH = 8;
export const QPDF_INPUT_NAME = 'input.pdf';
export const QPDF_OUTPUT_NAME = 'output.pdf';
export const QPDF_ENCRYPTION_BITS = 256;

export type ProtectMode = 'protect' | 'unlock';

export function validatePdfFile(file: PdfFileLike): { ok: true; warning?: string } | { ok: false; error: string } {
  const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!looksPdf) return { ok: false, error: `${file.name} is not a PDF file.` };
  if (file.size === 0) return { ok: false, error: `${file.name} is empty.` };
  if (file.size > MAX_PDF_FILE_BYTES) return { ok: false, error: `${file.name} is larger than 50 MB.` };
  if (file.size > LARGE_PDF_BYTES) {
    return {
      ok: true,
      warning: `${file.name} is large; protecting or unlocking may take a while and use a lot of memory on a phone.`,
    };
  }
  return { ok: true };
}

/** A PDF header must appear within the first 1024 bytes of the file. */
export function hasPdfHeader(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.byteLength, 1024);
  for (let start = 0; start <= limit - 5; start += 1) {
    if (
      bytes[start] === 0x25 &&
      bytes[start + 1] === 0x50 &&
      bytes[start + 2] === 0x44 &&
      bytes[start + 3] === 0x46 &&
      bytes[start + 4] === 0x2d
    ) {
      return true;
    }
  }
  return false;
}

export type PasswordCheck = { ok: true; warning?: string } | { ok: false; error: string };

function hasForbiddenPasswordChars(value: string): boolean {
  return /[\0\r\n]/.test(value);
}

export function validateProtectPassword(password: string, confirm: string, ownerPassword = ''): PasswordCheck {
  if (!password) return { ok: false, error: 'Enter a password to protect the PDF.' };
  if (hasForbiddenPasswordChars(password) || hasForbiddenPasswordChars(ownerPassword)) {
    return { ok: false, error: 'Passwords cannot contain line breaks or null characters.' };
  }
  if (password !== confirm) return { ok: false, error: 'The passwords do not match.' };
  if (password.length < RECOMMENDED_PASSWORD_LENGTH) {
    return {
      ok: true,
      warning: `Short passwords are easy to guess. Use at least ${RECOMMENDED_PASSWORD_LENGTH} characters for better protection.`,
    };
  }
  return { ok: true };
}

export function validateUnlockPassword(password: string): PasswordCheck {
  if (!password) return { ok: false, error: 'Enter the password that unlocks this PDF.' };
  if (hasForbiddenPasswordChars(password)) {
    return { ok: false, error: 'Passwords cannot contain line breaks or null characters.' };
  }
  return { ok: true };
}

export type QpdfInvocation = {
  inputName: string;
  outputName: string;
  args: string[];
};

/**
 * Build qpdf CLI arguments for the PROTECT/UNLOCK modes.
 * - protect: `--encrypt <user> <owner> 256 -- <in> <out>`
 * - unlock:  `--password=<pw> --decrypt -- <in> <out>`
 */
export function buildQpdfInvocation(request: {
  mode: ProtectMode;
  password: string;
  ownerPassword?: string;
}): QpdfInvocation {
  const inputName = QPDF_INPUT_NAME;
  const outputName = QPDF_OUTPUT_NAME;
  if (request.mode === 'protect') {
    const ownerPassword =
      request.ownerPassword && request.ownerPassword.length > 0 ? request.ownerPassword : request.password;
    return {
      inputName,
      outputName,
      args: ['--encrypt', request.password, ownerPassword, String(QPDF_ENCRYPTION_BITS), '--', inputName, outputName],
    };
  }
  return {
    inputName,
    outputName,
    args: [`--password=${request.password}`, '--decrypt', '--', inputName, outputName],
  };
}

export function basePdfName(name: string): string {
  const withoutPath = name.split(/[\\/]/).pop() ?? name;
  const withoutExtension = withoutPath.replace(/\.pdf$/i, '');
  const safe = withoutExtension
    .replace(/[^\w .-]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 60);
  return safe || 'document';
}

export function outputPdfName(sourceName: string, mode: ProtectMode): string {
  return `${mode === 'protect' ? 'protected' : 'unlocked'}-${basePdfName(sourceName)}.pdf`;
}

type ErrorDetails = {
  code?: string;
  message?: string;
  stderr?: string[];
  stdout?: string[];
};

function readErrorDetails(error: unknown): ErrorDetails {
  if (!error || typeof error !== 'object') {
    return { message: typeof error === 'string' ? error : '' };
  }
  const record = error as Record<string, unknown>;
  const lines = (value: unknown): string[] | undefined =>
    Array.isArray(value) ? value.filter((line): line is string => typeof line === 'string') : undefined;
  return {
    code: typeof record.code === 'string' ? record.code : undefined,
    message: typeof record.message === 'string' ? record.message : undefined,
    stderr: lines(record.stderr),
    stdout: lines(record.stdout),
  };
}

/** Turn qpdf-run errors into clear, user-facing messages without leaking internals. */
export function qpdfErrorMessage(mode: ProtectMode, error: unknown): string {
  const { code, message = '', stderr = [], stdout = [] } = readErrorDetails(error);
  const haystack = [message, ...stderr, ...stdout].join('\n').toLowerCase();

  if (
    code === 'QPDF_INIT_FAILED' ||
    /worker is unavailable|worker failed|failed to fetch|importscripts|webassembly|\.wasm|unable to load|networkerror|load failed/.test(
      haystack,
    )
  ) {
    return 'Could not start the PDF engine. Reload the page and try again.';
  }
  if (code === 'QPDF_TIMEOUT' || haystack.includes('timed out')) {
    return 'The PDF engine timed out. Try a smaller PDF or reload the page.';
  }
  if (code === 'QPDF_OUTPUT_MISSING') {
    return 'The PDF engine did not produce an output file. The PDF may be damaged.';
  }
  if (haystack.includes('invalid password') || haystack.includes('password')) {
    return mode === 'unlock'
      ? 'Incorrect password. Check it and try again.'
      : 'This PDF is already password-protected. Unlock it first, then protect it again.';
  }
  if (/pdf header|not a pdf|not a qpdf|damaged|corrupt|unexpected eof|trailer|syntax error|not a valid pdf/.test(haystack)) {
    return 'Could not read that PDF. It may be damaged or not a real PDF.';
  }
  return mode === 'unlock'
    ? 'Could not unlock that PDF. Check the password, or the file may be damaged.'
    : 'Could not protect that PDF. The file may be damaged.';
}
