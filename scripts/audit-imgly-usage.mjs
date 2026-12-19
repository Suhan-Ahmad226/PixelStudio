#!/usr/bin/env node
import {spawnSync} from 'node:child_process';

const result = spawnSync('git', [
  'grep', '-n', '-I', '-F', '@imgly/background-removal', '--',
  'src', 'api', 'scripts', 'tests', 'infrastructure', 'vite.config.ts',
  ':!scripts/audit-imgly-usage.mjs',
], {encoding: 'utf8'});

if (result.status === 1) {
  console.log('IMG.LY audit passed: no source references found.');
  process.exit(0);
}
if (result.status !== 0) {
  process.stderr.write(result.stderr || result.stdout || 'Unable to complete IMG.LY source audit.\n');
  process.exit(result.status || 2);
}

const lines = result.stdout.trim().split('\n').filter(Boolean);
const imports = lines.filter((line) =>
  /(?:^|[;{}\s])(?:import|export)\s+(?:[^;]*?\s+from\s+)?['"]@imgly\/background-removal['"]|\bimport\s*\(\s*['"]@imgly\/background-removal['"]|\brequire\s*\(\s*['"]@imgly\/background-removal['"]/.test(line)
);
if (imports.length) {
  console.error('IMG.LY executable imports found. Review before removing the AGPL dependency:');
  console.error(imports.join('\n'));
  process.exit(1);
}
console.log('IMG.LY audit passed: no static, dynamic, re-export or require imports found.');
console.log('Non-executable references retained for policy documentation / bundler exclusion:');
for (const line of lines) console.log(line);
