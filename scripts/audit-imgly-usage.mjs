#!/usr/bin/env node
import {spawnSync} from 'node:child_process';

const result = spawnSync('git', [
  'grep', '-n', '-I', '-i', '-E',
  '@imgly/background-removal|imgly.*background|background.*imgly',
  '--', 'src', 'api', 'scripts', 'tests', 'infrastructure', 'vite.config.ts',
  ':!scripts/audit-imgly-usage.mjs',
], {encoding: 'utf8'});

if (result.status === 1) {
  console.log('IMG.LY source audit passed: no imports or source references found.');
  process.exit(0);
}
if (result.status !== 0) {
  process.stderr.write(result.stderr || result.stdout || 'Unable to complete IMG.LY source audit.\n');
  process.exit(result.status || 2);
}
console.error('IMG.LY source references found. Do not remove the dependency until every reference is reviewed:');
console.error(result.stdout);
process.exit(1);
