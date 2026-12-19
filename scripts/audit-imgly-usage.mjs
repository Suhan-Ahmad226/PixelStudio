#!/usr/bin/env node
import {spawnSync} from 'node:child_process';

const patterns = [
  '@imgly/background-removal',
  '@imgly/[^[:space:]\x27\x22]+',
  'imgly[^[:space:]\x27\x22]*background',
  'background[^[:space:]\x27\x22]*imgly',
].join('|');

const result = spawnSync('git', [
  'grep', '-n', '-I', '-E', patterns, '--',
  'src', 'api', 'scripts', 'tests', 'app', 'components', 'pages',
], {encoding: 'utf8'});

if (result.status === 1) {
  console.log('IMG.LY source audit passed: no package imports or source references found in scanned application paths.');
  process.exit(0);
}
if (result.status !== 0) {
  process.stderr.write(result.stderr || result.stdout || 'Unable to complete IMG.LY source audit.\n');
  process.exit(result.status || 2);
}
console.error('IMG.LY source references found. Do not remove the dependency until every reference is reviewed:');
console.error(result.stdout);
process.exit(1);
