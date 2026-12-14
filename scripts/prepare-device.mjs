import { mkdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
if (process.platform === 'darwin' && !process.env.DOMINO_TEST_RUN) {
  const source = 'device/LocalIntelligence.swift';
  const executable = '.device/domino';
  const mtime = (file) => statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (mtime(executable) < mtime(source)) {
    mkdirSync('.device', { recursive: true });
    const result = spawnSync(
      'swiftc',
      ['-parse-as-library', '-module-cache-path', '.device/cache', source, '-o', executable],
      { timeout: 90000 }
    );
    if (result.status !== 0)
      console.warn('Apple model unavailable. The local simulator and workflow builder still work.');
  }
}
