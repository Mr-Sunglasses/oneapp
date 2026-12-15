// Generates AUTH_PASSWORD_HASH and SESSION_SECRET for AUTH_MODE=password.
// Usage: pnpm hash-password            (prompts without echoing)
//        printf 'secret' | pnpm hash-password --stdin
import { randomBytes, scryptSync } from 'node:crypto';

function hashPassword(password) {
  const salt = randomBytes(16);
  const N = 16384;
  const r = 8;
  const p = 1;
  const hash = scryptSync(password, salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function readFirstLineFromStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => (data += chunk));
    process.stdin.on('end', () => resolve((data.split(/\r?\n/)[0] ?? '').replace(/\r$/, '')));
  });
}

function readHiddenRaw(question) {
  return new Promise((resolve) => {
    const input = process.stdin;
    const output = process.stderr;
    const chars = [];

    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');
    output.write(question);

    const cleanup = () => {
      input.setRawMode(false);
      input.pause();
      input.removeListener('data', onData);
    };
    const finish = () => {
      cleanup();
      output.write('\n');
      resolve(chars.join(''));
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === '\u0003') {
          // Ctrl+C
          cleanup();
          output.write('\n');
          process.exit(130);
        } else if (char === '\r' || char === '\n' || char === '\u0004') {
          // Enter or Ctrl+D
          finish();
          return;
        } else if (char === '\u007f' || char === '\b') {
          if (chars.length > 0) {
            chars.pop();
            output.write('\b \b');
          }
        } else if (char >= ' ') {
          chars.push(char);
          output.write('*');
        }
      }
    };
    input.on('data', onData);
  });
}

const useStdin = process.argv.slice(2).includes('--stdin');
let password;
if (!process.stdin.isTTY || useStdin) {
  // --stdin reads the first line from stdin, and non-TTY input is always read
  // this way; if stdin is a TTY, raw mode still keeps the password hidden.
  password = process.stdin.isTTY
    ? await readHiddenRaw('New instance password: ')
    : await readFirstLineFromStdin();
} else {
  password = await readHiddenRaw('New instance password: ');
}

if (!password || password.length < 8) {
  console.error('\nUse a password with at least 8 characters.');
  process.exit(1);
}
if (password.length > 1024) {
  console.error('\nThat password is too long.');
  process.exit(1);
}

console.log('\nAdd these to your .env or compose environment (keep them secret):\n');
console.log(`AUTH_MODE=password`);
console.log(`AUTH_PASSWORD_HASH='${hashPassword(password)}'`);
console.log(`SESSION_SECRET='${randomBytes(32).toString('base64url')}'`);
console.log('\nSet AUTH_SCOPE=all to lock every tool, or leave the default (server-tools) to lock only server lookups.');
console.log('Restart the container after changing environment variables.');
