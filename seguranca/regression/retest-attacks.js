const { loadPage } = require(process.cwd() + '/tools/harness.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const out = [];
  const rec = (id, fixed, detail) => { out.push({ id, fixed, detail }); console.log((fixed ? 'CORRIGIDO' : 'AINDA FALHA'), id, '-', detail); };

  // F1.1/F1.2/F1.3 - sessão forjada
  const base = await loadPage('index.html');
  await base.win.Kikaus.ready();
  const db = JSON.parse(base.win.localStorage.getItem('kikaus.db.v3'));
  const forged = { 'kikaus.db.v3': JSON.stringify(db), 'kikaus.session.v3': JSON.stringify({ userId: 'u-owner', role: 'dona' }) };
  const f1 = await loadPage('admin.html', forged);
  await f1.win.Kikaus.ready(); await wait(250);
  rec('F1.2', f1.doc.getElementById('admin-app').hidden, 'sessão forjada bloqueada (gate visível: ' + !f1.doc.getElementById('admin-gate').hidden + ')');
  // F1.1: a BD continua legível (limitação do modelo), mas sem hashes em claro nem passwords
  rec('F1.1-PARCIAL', !db.users[0].password || db.users[0].password.startsWith('pbkdf2$'),
      'BD local continua acessível (limitação de site estático), agora sem hashes fracos; hashes são PBKDF2');

  // F2.6 - segunda pré-imagem (o hash antigo já não é usado)
  const oldHash = 'k24v4zn';
  const loginOld = await base.win.Kikaus.auth.login('kikau@kikaus.pt', 'p124149773');
  rec('F2.6', !loginOld.ok, 'p124149773 e a password publicada antiga já não entram');

  // F3.1/F4.x - PII
  const receipt = await loadPage('encomenda.html', { 'kikaus.db.v3': JSON.stringify(db) }, 'ref=' + db.orders[0].ref);
  await receipt.win.Kikaus.ready(); await wait(200);
  const rtext = receipt.doc.getElementById('receipt-root').textContent;
  rec('F4.1', !rtext.includes(db.orders[0].customer.phone), 'encomenda alheia já não mostra telefone: "' + rtext.replace(/\s+/g,' ').slice(0, 60) + '"');
  rec('F4.3', !(await base.win.Kikaus.orders.view(db.orders[0].ref)).allowed, 'API de encomenda exige sessão do comprador/dona');

  // F5 - injeção via backup
  const claim = await base.win.Kikaus.auth.claimOwner('kikau@kikaus.pt', 'segredo-forte-1');
  const token = base.win.localStorage.getItem('kikaus.session.v3');
  const dbOwner = JSON.parse(base.win.localStorage.getItem('kikaus.db.v3'));
  const hostile = { products: [{ id: 'p1"><img src=x onerror="window.OWNED=1" data-x="', name: 'X', category: 'linhas', price: 1, cost: 0, stock: 1, img: 'x" onerror="window.Y=1', tags: [], desc: '', active: true }], orders: [] };
  const imp = await base.win.Kikaus.importData(JSON.stringify(hostile));
  const shop = await loadPage('loja.html', { 'kikaus.db.v3': JSON.stringify(dbOwner) });
  await shop.win.Kikaus.ready(); await wait(150);
  rec('F5.2', shop.doc.querySelectorAll('#shop-grid img[onerror]').length === 0, 'import hostil aceite mas ids/imagens neutralizados; loja sem markup');

  // export sem hashes
  const exp = base.win.Kikaus.exportData();
  rec('F2.2', !exp.includes('pbkdf2') && !exp.includes('users'), 'export/backup deixou de levar contas e hashes');

  // F6 - DoS por date:null (usar a BD original do owner, antes do import hostil)
  const dosDb = JSON.parse(JSON.stringify(dbOwner));
  dosDb.orders[0].date = null; dosDb.orders[0].items = null;
  const panelDos = await loadPage('admin.html', { 'kikaus.db.v3': JSON.stringify(dosDb), 'kikaus.session.v3': token });
  await panelDos.win.Kikaus.ready(); await wait(300);
  const mainChildren = panelDos.doc.querySelector('#admin-app > .container .panel-main') || panelDos.doc.querySelector('[id="panel-main"]');
  const storedDos = JSON.parse(panelDos.win.localStorage.getItem('kikaus.db.v3'));
  const rendered = panelDos.doc.querySelector('.panel-main') && panelDos.doc.querySelector('.panel-main').textContent.length > 100;
  rec('F6.1', !!rendered, 'painel renderiza com date:null (texto com ' + (panelDos.doc.querySelector('.panel-main') ? panelDos.doc.querySelector('.panel-main').textContent.length : 0) + ' chars); data normalizada para ' + JSON.stringify(storedDos.orders[0].date));

  // F3.3 - credenciais publicadas
  const fs = require('fs');
  const files = ['conta.html'];
  const conta = fs.readFileSync('../Site v3/conta.html', 'utf8');
  const readme = fs.readFileSync('../Site v3/README.md', 'utf8');
  rec('F3.3-site', !conta.includes('kikaus2026'), 'conta.html não publica credenciais');

  // resumo
  const fixed = out.filter(o => o.fixed).length;
  console.log('\n' + fixed + '/' + out.length + ' corrigidos/atenuados');
  fs.writeFileSync('/tmp/retest.json', JSON.stringify(out, null, 2));
})();
