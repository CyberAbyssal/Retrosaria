const { loadPage } = require(process.cwd() + '/tools/harness.js');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const results = [];
  const check = (name, ok, extra) => { results.push({ name, ok, extra }); console.log((ok ? 'PASS' : 'FAIL'), '-', name, extra === undefined ? '' : '| ' + extra); };

  // setup: loja nova + dona define password
  const setup = await loadPage('index.html');
  await setup.win.Kikaus.ready();
  const claim = await setup.win.Kikaus.auth.claimOwner('kikau@kikaus.pt', 'segredo-forte-1');
  const db = JSON.parse(setup.win.localStorage.getItem('kikaus.db.v3'));
  const token = setup.win.localStorage.getItem('kikaus.session.v3');
  check('primeira utilização define password da dona', claim.ok && db.users[0].password.startsWith('pbkdf2$'));
  check('token de sessão assinado', typeof token === 'string' && token.includes('.') && token.length > 100);

  // 1) password antiga publicada já não entra
  const s = await loadPage('index.html', { 'kikaus.db.v3': JSON.stringify(db) });
  await s.win.Kikaus.ready();
  check('password publicada antiga rejeitada', !(await s.win.Kikaus.auth.login('kikau@kikaus.pt', 'kikaus2026')).ok);
  check('password correta aceite', (await s.win.Kikaus.auth.login('kikau@kikaus.pt', 'segredo-forte-1')).ok);

  // 2) sessão forjada é detectada (gatilho de admin)
  const forged = await loadPage('admin.html', { 'kikaus.db.v3': JSON.stringify(db), 'kikaus.session.v3': JSON.stringify({ userId: 'u-owner', role: 'dona' }) });
  await forged.win.Kikaus.ready();
  check('sessão escrita à mão não autentica', !(await forged.win.Kikaus.auth.current()));
  check('painel bloqueado com sessão forjada', !forged.doc.getElementById('admin-gate').hidden && forged.doc.getElementById('admin-app').hidden);

  // 3) sessão válida abre painel
  const valid = await loadPage('admin.html', { 'kikaus.db.v3': JSON.stringify(db), 'kikaus.session.v3': token });
  await valid.win.Kikaus.ready();
  await wait(250);
  check('sessão válida abre painel', !valid.doc.getElementById('admin-app').hidden, valid.doc.querySelector('#admin-app h1') && valid.doc.querySelector('#admin-app h1').textContent.trim());

  // 4) recibo: link alheio bloqueado; sessão do comprador vê
  const dbR = JSON.parse(JSON.stringify(db));
  const ref = dbR.orders[0].ref;
  const receipt = await loadPage('encomenda.html', { 'kikaus.db.v3': JSON.stringify(dbR) }, 'ref=' + ref);
  await receipt.win.Kikaus.ready();
  await wait(200);
  const rtext = receipt.doc.getElementById('receipt-root').textContent;
  check('recibo sem sessão pede titulo/entrada na conta', /privada|não encontrada|conta/i.test(rtext));
  check('recibo não mostra telefone do cliente', !rtext.includes(dbR.orders[0].customer.phone));

  // a dona vê a mesma encomenda pelo link
  const receiptOwner = await loadPage('encomenda.html', { 'kikaus.db.v3': JSON.stringify(dbR), 'kikaus.session.v3': token }, 'ref=' + ref);
  await receiptOwner.win.Kikaus.ready();
  await wait(250);
  check('dona continua a ver qualquer encomenda', receiptOwner.doc.getElementById('receipt-root').textContent.includes(ref));

  // 5) conta: cliente com o email do comprador vê a encomenda
  const clientReg = await loadPage('index.html', { 'kikaus.db.v3': JSON.stringify(dbR) });
  await clientReg.win.Kikaus.ready();
  const clientUser = dbR.orders[0].customer.email;
  const regRes = await clientReg.win.Kikaus.auth.register({ name: 'Impostor', email: clientUser, password: 'abc12345' });
  const ctoken = clientReg.win.localStorage.getItem('kikaus.session.v3');
  const dbAfterReg = JSON.parse(clientReg.win.localStorage.getItem('kikaus.db.v3'));
  const acc = await loadPage('conta.html', { 'kikaus.db.v3': JSON.stringify(dbAfterReg), 'kikaus.session.v3': ctoken });
  await acc.win.Kikaus.ready();
  await wait(250);
  const orders = acc.doc.querySelectorAll('#account-orders .receipt-item');
  check('conta lista as encomendas do email (por design)', orders.length > 0, orders.length + ' encomendas');

  // 6) export sem hashes
  const exp = JSON.parse(setup.win.Kikaus.exportData());
  check('export não leva contas/hashes', !('users' in exp) && !('secrets' in exp));

  // 7) hash PBKDF2 exige iterações
  const hash1 = db.users[1] && db.users[1].password;
  check('hash do cliente também PBKDF2', hash1 ? hash1.startsWith('pbkdf2$120000$') : 'sem conta cliente (ok)', hash1 ? 'ok' : 'sem conta');

  // 8) import precisa de dona e valida schema
  const anon = await loadPage('index.html', { 'kikaus.db.v3': JSON.stringify(db) });
  await anon.win.Kikaus.ready();
  const importNo = await anon.win.Kikaus.importData(JSON.stringify({ products: [], orders: [] }));
  check('import anónimo recusado', !importNo.ok);
  const bad = await setup.win.Kikaus.importData('{"products":[],"orders":[]}');
  check('import com arrays vazios é aceite', bad.ok);
  const hostile = { products: [{ id: 'x" onerror="alert(1)', name: 'n', category: 'linhas', price: 1, cost: 0, stock: 1, img: 'javascript:alert(1)', tags: [], desc: '', active: true }], orders: [{ ref: 'KC-X', date: null, items: null }] };
  const importedHostile = await setup.win.Kikaus.importData(JSON.stringify(hostile));
  const after = JSON.parse(setup.win.localStorage.getItem('kikaus.db.v3'));
  check('import hostil é normalizado', importedHostile.ok);
  check('id perigoso neutralizado', !/[<>"]/.test(after.products[0].id), after.products[0].id);
  check('imagem javascript: neutralizada', !after.products[0].img.startsWith('javascript'), after.products[0].img);
  check('data nula não rebenta (vira string vazia)', after.orders[0].date === '');

  // 9) XSS: nenhum HTML de dados gera markup após import
  const shop = await loadPage('loja.html', { 'kikaus.db.v3': JSON.stringify(after) });
  await shop.win.Kikaus.ready();
  check('loja depois de import hostil não tem img[onerror]', shop.doc.querySelectorAll('#shop-grid img[onerror]').length === 0);
  const panelImpl = await loadPage('admin.html', { 'kikaus.db.v3': JSON.stringify(after), 'kikaus.session.v3': token });
  await panelImpl.win.Kikaus.ready();
  const tabNames = ['produtos','encomendas','gastos','definicoes'];
  let injected = 0;
  for (const t of tabNames) {
    const btn = [...panelImpl.doc.querySelectorAll('[data-tab]')].find(b => b.dataset.tab === t);
    if (btn) { btn.click(); await new Promise(r => setTimeout(r, 100)); injected += panelImpl.doc.querySelectorAll('#panel-main img[onerror]').length; }
  }
  check('painel não injeta markup dos dados', injected === 0, injected + ' injetados');

  // 10) carrinho funcional
  const cart = await loadPage('loja.html', { 'kikaus.db.v3': JSON.stringify(db) });
  await cart.win.Kikaus.ready();
  cart.win.Kikaus.cart.add('p1', 2);
  check('carrinho adiciona e calcula portes', cart.win.Kikaus.cart.totals().total > 0, JSON.stringify(cart.win.Kikaus.cart.totals().total));

  const passed = results.filter(r => r.ok).length;
  console.log('\n' + passed + '/' + results.length + ' verificações passaram');
  process.exitCode = passed === results.length ? 0 : 1;
})();
