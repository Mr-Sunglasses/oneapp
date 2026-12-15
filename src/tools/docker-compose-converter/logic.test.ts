import { describe, expect, it } from 'vitest';
import { dockerRunToCompose, tokenizeCommand } from './logic';

describe('docker run to Compose', () => {
  it('tokenizes quoted commands and line continuations', () => {
    expect(tokenizeCommand(`docker run --name "my app" -e 'A=b c' alpine echo "hello world"`)).toEqual([
      'docker', 'run', '--name', 'my app', '-e', 'A=b c', 'alpine', 'echo', 'hello world',
    ]);
  });

  it('converts a typical web container', () => {
    const result = dockerRunToCompose('docker run -d --name web -p 8080:80 -v /data:/usr/share/nginx/html:ro -e TZ=UTC --restart unless-stopped nginx:alpine');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.yaml).toContain('services:\n  web:\n    image: "nginx:alpine"');
    expect(result.yaml).toContain('      - "8080:80"');
    expect(result.yaml).toContain('      - "/data:/usr/share/nginx/html:ro"');
    expect(result.yaml).toContain('      - "TZ=UTC"');
    expect(result.yaml).toContain('    restart: "unless-stopped"');
    expect(result.yaml).toContain('    container_name: "web"');
    expect(result.warnings.join(' ')).toContain('Detach');
  });

  it('includes caps, read-only, tmpfs, command and networks', () => {
    const result = dockerRunToCompose('docker run --name lab --cap-drop ALL --cap-add NET_ADMIN --read-only --tmpfs /tmp --network backend -u 1000 alpine sh -c "echo hi"');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.yaml).toContain('cap_drop:\n      - "ALL"');
    expect(result.yaml).toContain('cap_add:\n      - "NET_ADMIN"');
    expect(result.yaml).toContain('read_only: true');
    expect(result.yaml).toContain('tmpfs:\n      - "/tmp"');
    expect(result.yaml).toContain('user: "1000"');
    expect(result.yaml).toContain('networks:\n      - "backend"');
    expect(result.yaml).toContain('networks:\n  "backend": {}');
    expect(result.yaml).toContain('command: ["sh", "-c", "echo hi"]');
  });

  it('only emits container_name when --name is given', () => {
    const result = dockerRunToCompose('docker run -p 8080:80 postgres:16');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.yaml).toContain('services:\n  postgres-16:\n    image: "postgres:16"');
    expect(result.yaml).not.toContain('container_name');
  });

  it('supports attached short flags and host networking', () => {
    const result = dockerRunToCompose('docker run -p8080:80 -eFOO=bar --network host postgres:16');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.yaml).toContain('"8080:80"');
    expect(result.yaml).toContain('"FOO=bar"');
    expect(result.yaml).toContain('network_mode: "host"');
    expect(result.warnings.join(' ')).toContain('Host networking');
  });

  it('rejects non-run commands, missing images and unknown options', () => {
    expect(dockerRunToCompose('docker ps').ok).toBe(false);
    expect(dockerRunToCompose('docker run -p 80').ok).toBe(false);
    expect(dockerRunToCompose('docker run --privileged ubuntu').ok).toBe(false);
    expect(dockerRunToCompose('').ok).toBe(false);
  });
});
