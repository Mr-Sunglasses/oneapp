export type DockerComposeResult = { ok: true; yaml: string; warnings: string[] } | { ok: false; error: string };

const VALUE_FLAGS = new Set([
  '-p', '--publish', '-v', '--volume', '-e', '--env', '--env-file', '--name', '--restart', '--network',
  '--cap-add', '--cap-drop', '--security-opt', '--tmpfs', '-u', '--user', '--entrypoint', '--hostname', '-h',
  '--workdir', '-w', '--memory', '-m', '--cpus', '--device', '--platform',
]);
const BOOLEAN_FLAGS = new Set(['-d', '--detach', '--rm', '--read-only', '-it', '-i', '-t']);

export function tokenizeCommand(command: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (const char of command.trim()) {
    if (escaped) { current += char; escaped = false; continue; }
    if (char === '\\') { escaped = true; continue; }
    if (quote) { if (char === quote) quote = null; else current += char; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (/\s/.test(char)) { if (current) { tokens.push(current); current = ''; } continue; }
    current += char;
  }
  if (current) tokens.push(current);
  return tokens;
}

function splitFlag(token: string): [string, string | null] {
  if (token.startsWith('-p') && token.length > 2) return ['-p', token.slice(2)];
  if (token.startsWith('-v') && token.length > 2) return ['-v', token.slice(2)];
  if (token.startsWith('-e') && token.length > 2 && !token.startsWith('--')) return ['-e', token.slice(2)];
  if (token.startsWith('-u') && token.length > 2) return ['-u', token.slice(2)];
  const index = token.indexOf('=');
  if (index > 0) return [token.slice(0, index), token.slice(index + 1)];
  return [token, null];
}

function yamlString(value: string): string {
  return JSON.stringify(value);
}

export function dockerRunToCompose(command: string): DockerComposeResult {
  const tokens = tokenizeCommand(command.replace(/\\\n/g, ' '));
  if (tokens.length === 0) return { ok: false, error: 'Paste a docker run command.' };
  let index = 0;
  if (tokens[0] === 'docker') index += 1;
  if (tokens[index] === 'container') index += 1;
  if (tokens[index] !== 'run') return { ok: false, error: 'Expected a command beginning with "docker run".' };
  index += 1;

  const values: Record<string, string[]> = {};
  const booleans = new Set<string>();
  const warnings: string[] = [];
  const add = (flag: string, value: string) => { (values[flag] ??= []).push(value); };

  while (index < tokens.length) {
    const raw = tokens[index]!;
    if (!raw.startsWith('-') || raw === '-') break;
    const [flag, inline] = splitFlag(raw);
    if (BOOLEAN_FLAGS.has(flag)) { booleans.add(flag); index += 1; continue; }
    if (VALUE_FLAGS.has(flag)) {
      const value = inline ?? tokens[index + 1];
      if (value === undefined) return { ok: false, error: `${flag} needs a value.` };
      add(flag, value);
      index += inline === null ? 2 : 1;
      continue;
    }
    return { ok: false, error: `Unsupported docker run option: ${flag}` };
  }

  const image = tokens[index];
  if (!image) return { ok: false, error: 'No image name was found.' };
  index += 1;
  const commandParts = tokens.slice(index);
  const containerName = values['--name']?.[0];
  const imageName = image.split('/').pop()?.replace(/[^a-z0-9_.-]/gi, '-').replace(/^[^a-z0-9]+/i, '') ?? 'app';
  const serviceName = (containerName ?? imageName).toLowerCase().replace(/[^a-z0-9_.-]/g, '-') || 'app';
  const publish = [...(values['-p'] ?? []), ...(values['--publish'] ?? [])];
  const volumes = [...(values['-v'] ?? []), ...(values['--volume'] ?? [])];
  const environment = [...(values['-e'] ?? []), ...(values['--env'] ?? [])];
  const envFiles = [...(values['--env-file'] ?? [])];
  const capAdd = values['--cap-add'] ?? [];
  const capDrop = values['--cap-drop'] ?? [];
  const securityOpt = values['--security-opt'] ?? [];
  const tmpfs = values['--tmpfs'] ?? [];
  const devices = values['--device'] ?? [];
  const user = values['-u']?.[0] ?? values['--user']?.[0];
  const entrypoint = values['--entrypoint']?.[0];
  const hostname = values['--hostname']?.[0] ?? values['-h']?.[0];
  const workdir = values['--workdir']?.[0] ?? values['-w']?.[0];
  const memory = values['--memory']?.[0] ?? values['-m']?.[0];
  const cpus = values['--cpus']?.[0];
  const platform = values['--platform']?.[0];
  const network = values['--network']?.[0];
  const restart = values['--restart']?.[0];
  if (booleans.has('--rm')) warnings.push('--rm has no Compose equivalent; the container will not delete itself on exit.');
  if (booleans.has('-it') || booleans.has('-i') || booleans.has('-t')) warnings.push('Interactive TTY flags are not represented in Compose; use `docker compose run` for an interactive shell.');
  if (booleans.has('-d') || booleans.has('--detach')) warnings.push('Detach mode was ignored; `docker compose up -d` controls that.');
  if (network === 'host') warnings.push('Host networking is host-specific; Compose uses `network_mode: host` below.');
  if (network === 'none') warnings.push('Network mode "none" is host-specific; Compose uses `network_mode: none` below.');

  const lines: string[] = ['services:', `  ${serviceName}:`, `    image: ${yamlString(image)}`];
  if (publish.length) lines.push('    ports:', ...publish.map((value) => `      - ${yamlString(value)}`));
  if (volumes.length) lines.push('    volumes:', ...volumes.map((value) => `      - ${yamlString(value)}`));
  if (environment.length) lines.push('    environment:', ...environment.map((value) => `      - ${yamlString(value)}`));
  if (envFiles.length) lines.push('    env_file:', ...envFiles.map((value) => `      - ${yamlString(value)}`));
  if (capAdd.length) lines.push('    cap_add:', ...capAdd.map((value) => `      - ${yamlString(value)}`));
  if (capDrop.length) lines.push('    cap_drop:', ...capDrop.map((value) => `      - ${yamlString(value)}`));
  if (securityOpt.length) lines.push('    security_opt:', ...securityOpt.map((value) => `      - ${yamlString(value)}`));
  if (tmpfs.length) lines.push('    tmpfs:', ...tmpfs.map((value) => `      - ${yamlString(value)}`));
  if (devices.length) lines.push('    devices:', ...devices.map((value) => `      - ${yamlString(value)}`));
  if (booleans.has('--read-only')) lines.push('    read_only: true');
  if (restart) lines.push(`    restart: ${yamlString(restart)}`);
  if (hostname) lines.push(`    hostname: ${yamlString(hostname)}`);
  if (workdir) lines.push(`    working_dir: ${yamlString(workdir)}`);
  if (user) lines.push(`    user: ${yamlString(user)}`);
  if (entrypoint) lines.push(`    entrypoint: ${yamlString(entrypoint)}`);
  if (memory) lines.push(`    mem_limit: ${yamlString(memory)}`);
  if (cpus) lines.push(`    cpus: ${yamlString(cpus)}`);
  if (platform) lines.push(`    platform: ${yamlString(platform)}`);
  if (network === 'host' || network === 'none') lines.push(`    network_mode: ${yamlString(network)}`);
  else if (network) {
    lines.push(`    networks:`, `      - ${yamlString(network)}`);
    lines.push('networks:', `  ${yamlString(network)}: {}`);
  }
  if (commandParts.length) lines.push(`    command: [${commandParts.map(yamlString).join(', ')}]`);
  if (containerName) lines.push(`    container_name: ${yamlString(containerName)}`);

  return { ok: true, yaml: lines.join('\n'), warnings };
}
