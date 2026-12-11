'use strict';
/* ATAQUE 06 — Negação de serviço local por importação de backup malformado.
   importData() só valida que products/orders são arrays; os campos internos
   ficam como vierem do ficheiro. Um backup com date=null derruba o painel
   inteiro (localeCompare sobre null) e a dona só recupera limpando o browser. */
const fs = require('fs');
const path = require('path');
const { loadPage } = require('../tools/harness.js');

const OUT = path.resolve(__dirname, '..', 'evidence');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const result = { attack: 'backup-dos', findings: [] };
  const base = await loadPage('index.html');
  const db = JSON.parse(base.win.localStorage.getItem('kikaus.db.v2'));

  // 1. Entrada má: uma encomenda com date nula e status numérico.
  const evil = JSON.parse(JSON.stringify(db));
  evil.orders[0] = Object.assign({}, evil.orders[0], { date: null, status: 12345, items: null });
  let crashed = null;
  let panelMainChildren = null;
  try {
    const p = await loadPage('admin.html', {
      'kikaus.db.v2': JSON.stringify(evil),
      'kikaus.session.v2': '{"userId":"u-owner"}'
    });
    const main = p.doc.getElementById('panel-main');
    panelMainChildren = main ? main.children.length : null;
    crashed = panelMainChildren === 0;
    result.error = p.win.__lastError || null;
  } catch (error) {
    crashed = true;
    result.thrown = error.message;
  }
  result.findings.push({
    id: 'F6.1',
    title: 'Backup com um campo nulo deixa o painel em branco',
    detail: 'orderList() ordena por b.date.localeCompare(a.date); com date:null a ordenação lança exceção durante bootPanel() e o painel nunca renderiza (main vazio). A dona perde acesso ao painel até limpar os dados do browser.',
    evidence: { crashed, panelMainChildren, input: { date: null, status: 12345, items: null } }
  });

  // 2. Restante superfície de import: sem verificação de schema, sem limites.
  result.findings.push({
    id: 'F6.2',
    title: 'importData() confia na estrutura do ficheiro',
    detail: 'importData só verifica Array.isArray(products) e Array.isArray(orders). Users, settings e o resto são aceites como estiverem: abre caminho para campos em falta/nulos e para a injeção do ataque 05.',
    evidence: {
      validatedFields: ['products (array)', 'orders (array)'],
      unvalidated: ['users', 'settings', 'expenses', 'counter', 'campos internos de cada registo']
    }
  });

  result.runRecovery = 'A recuperação exige localStorage.clear() ou "Repor dados de demonstração" (que apaga produtos reais).';

  fs.writeFileSync(path.join(OUT, '06-backup-dos.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
})();
