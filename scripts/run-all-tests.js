import { spawnSync } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const suites = [
  ['unit', ['run', 'test:unit', '--prefix', 'backend']],
  ['PostgreSQL integration', ['run', 'test:integration', '--prefix', 'backend']],
  ['live local blockchain', ['run', 'test:blockchain-live', '--prefix', 'backend']],
  ['browser E2E', ['run', 'test:e2e', '--prefix', 'frontend']],
];
const results = [];

for (const [name, args] of suites) {
  console.log(`\n===== ${name} =====`);
  const result = spawnSync(npm, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  results.push({ name, status: result.status ?? 1, error: result.error?.message });
}

console.log('\n===== suite summary =====');
for (const result of results) {
  console.log(`${result.status === 0 ? 'VERIFIED' : 'FAILED OR BLOCKED'}: ${result.name}${result.error ? ` (${result.error})` : ''}`);
}
process.exit(results.every((result) => result.status === 0) ? 0 : 1);
