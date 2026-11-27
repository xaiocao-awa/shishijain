import { spawn } from 'node:child_process';
import electronPath from 'electron';

// Some development terminals export ELECTRON_RUN_AS_NODE globally.
delete process.env.ELECTRON_RUN_AS_NODE;
const child = spawn(electronPath, [process.cwd()], {
  env: process.env,
  stdio: 'inherit',
});

const stop = () => {
  if (!child.killed) child.kill();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
child.on('exit', (code) => process.exit(code ?? 0));
