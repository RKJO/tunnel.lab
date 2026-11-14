/**
 * `npm run wideo`: makes sure the tool's venv exists, then starts Vite on its own config (127.0.0.1 only).
 * It never installs SAM 3D Body: that is the explicit `body3d-setup.sh` (4 GB), the page says so when it is missing.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const VENV = join(HERE, 'venv');

/** The commands to run in order: `{ command, args, cwd }`. */
export function startPlan({ hasVenv }) {
  const vite = { command: join(ROOT, 'node_modules', '.bin', 'vite'), args: ['--config', 'vite.wideo.config.js', '--open', '/wideo.html'], cwd: ROOT };
  if (hasVenv) return [vite];
  return [
    { command: 'python3', args: ['-m', 'venv', 'venv'], cwd: HERE },
    { command: join(VENV, 'bin', 'pip'), args: ['install', '-r', 'requirements.txt'], cwd: HERE },
    vite,
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const { command, args, cwd } of startPlan({ hasVenv: existsSync(join(VENV, 'bin', 'python')) })) {
    const { status } = spawnSync(command, args, { cwd, stdio: 'inherit' });
    if (status !== 0) process.exit(status ?? 1);
  }
}
