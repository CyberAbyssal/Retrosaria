'use strict';
/* Corre as duas baterias de regressão e devolve falha se algo não passar. */
const { execFileSync } = require('child_process');
const path = require('path');
let failed = false;
for (const file of ['after-fixes.js', 'retest-attacks.js']) {
  try {
    const out = execFileSync(process.execPath, [path.join(__dirname, file)], { encoding: 'utf8', timeout: 600000 });
    const tail = out.trim().split('\n').slice(-2).join(' | ');
    console.log('✓', file, '→', tail);
  } catch (error) {
    failed = true;
    console.log('✗', file, '→', (error.stdout || '').trim().split('\n').slice(-3).join(' | '));
  }
}
process.exitCode = failed ? 1 : 0;
