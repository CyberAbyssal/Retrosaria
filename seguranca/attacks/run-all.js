'use strict';
/* Runner: executa todos os ataques por ordem e imprime um resumo. */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const scripts = fs.readdirSync(dir).filter(f => /^\d+[a-z]?-.+\.js$/.test(f)).sort();
let total = 0;
const rows = [];
for (const file of scripts) {
  process.stdout.write('▶ ' + file + ' … ');
  const t = Date.now();
  try {
    const out = execFileSync(process.execPath, [path.join(dir, file)], { encoding: 'utf8', timeout: 600000 });
    const json = JSON.parse(out.slice(out.lastIndexOf('\n{') + 1));
    const findings = (json.findings || []).length;
    total += findings;
    rows.push({ file, findings, ms: Date.now() - t, status: 'ok' });
    console.log(findings + ' findings (' + (Date.now() - t) + ' ms)');
  } catch (error) {
    rows.push({ file, status: 'ERRO', error: error.message });
    console.log('ERRO: ' + error.message);
  }
}
console.log('\nTotal de descobertas: ' + total);
console.table(rows);
process.exitCode = rows.some(r => r.status !== 'ok') ? 1 : 0;
