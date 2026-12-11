'use strict';
/* Kikau's Retrosaria — pequena base de dados da loja.
   Guarda tudo no próprio navegador (localStorage). Sem servidor, sem contas externas.
   Versão endurecida (segurança):
   - palavras-passe com PBKDF2-SHA-256 + salt (security.js);
   - sessões assinadas com HMAC e expiração;
   - a dona arranca com uma palavra-passe temporária mostrada uma única vez,
     em vez da antiga password fixa publicada no README;
   - backups e dados importados passam por validação de schema. */
(function () {
  const Sec = window.KikausSecurity;
  if (!Sec) {
    console.error('security.js tem de ser carregado antes de store.js.');
    return;
  }

  const DB_KEY = 'kikaus.db.v3';
  const LEGACY_DB_KEY = 'kikaus.db.v2';
  const SESSION_KEY = 'kikaus.session.v3';
  const LEGACY_SESSION_KEY = 'kikaus.session.v2';
  const CART_KEY = 'kikaus.cart.v2';
  const memory = {};

  /* ---------- armazenamento com recurso a memória quando o navegador bloqueia ---------- */
  let canPersist = (() => {
    try {
      const k = '__kikaus_test__';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (error) {
      return false;
    }
  })();

  function readRaw(key) {
    if (canPersist) {
      try { return window.localStorage.getItem(key); } catch (error) { /* ignora */ }
    }
    return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
  }

  function writeRaw(key, value) {
    if (canPersist) {
      try { window.localStorage.setItem(key, value); return; } catch (error) { canPersist = false; }
    }
    memory[key] = value;
  }

  function removeRaw(key) {
    if (canPersist) {
      try { window.localStorage.removeItem(key); } catch (error) { /* ignora */ }
    }
    delete memory[key];
  }

  /* ---------- utilidades ---------- */
  const round = value => Math.round(Number(value) * 100) / 100;
  const moneyFmt = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
  const money = value => moneyFmt.format(Number(value) || 0);
  const escape = value => String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  const safeDate = value => (isDate(value) ? value : '');

  /* Compara sequências sem revelar posições por tempo (uso didático). */
  function same(a, b) {
    const left = String(a || '');
    const right = String(b || '');
    if (left.length !== right.length) return false;
    let diff = 0;
    for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
    return diff === 0;
  }

  function uid(prefix) {
    return prefix + Sec.randomId(9).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 9);
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  /* ---------- catálogo e dados iniciais ---------- */
  const CATEGORIES = {
    linhas: 'Linhas & fios',
    fitas: 'Fitas & rendas',
    botoes: 'Botões com história',
    essenciais: 'Pequenos essenciais'
  };

  const IMAGES = [
    'assets/cotton-spools.webp', 'assets/yarn-pile.webp', 'assets/yarn-color.webp',
    'assets/vintage-spools.webp', 'assets/lace.webp', 'assets/buttons-muted.webp',
    'assets/buttons-vintage.webp', 'assets/needle-tools.webp', 'assets/knitting-hands.webp',
    'assets/hero-spools.webp', 'assets/produto-botoes.webp', 'assets/produto-rendas.webp',
    'assets/produto-agulhas.webp', 'assets/produto-estojo.webp', 'assets/produto-tesoura.webp',
    'assets/produto-botoes-vintage.webp', 'assets/produto-algodao.webp'
  ];

  const SEED_PRODUCTS = [
    { id: 'p1', name: 'Novelos de algodão "Aveiro"', category: 'linhas', price: 14.9, cost: 7.4, stock: 26, img: 'assets/produto-algodao.webp', tags: ['Algodão', '6 novelos'], desc: 'Seis novelos de algodão macio em tons de cru, rosa e salva. Perfeitos para croché, tricô ou pequenos remates à máquina.', active: true, featured: true },
    { id: 'p2', name: 'Fio de lã merino "Serra"', category: 'linhas', price: 18.5, cost: 9.8, stock: 14, img: 'assets/yarn-pile.webp', tags: ['Lã merino', '100 g'], desc: 'Lã merino de torção suave, quente sem picar. Uma meada de 100 g dá para um gorro ou uma gola.', active: true, featured: true },
    { id: 'p3', name: 'Caixa de cores "Jardim"', category: 'linhas', price: 32, cost: 16.5, stock: 9, img: 'assets/yarn-color.webp', tags: ['12 novelos', 'Oferta'], desc: 'Doze meadas em tons de jardim dentro de uma caixa de cartão. A prenda certa para quem está a começar.', active: true, featured: true },
    { id: 'p4', name: 'Linha de algodão cru 100 g', category: 'linhas', price: 6.4, cost: 2.6, stock: 48, img: 'assets/cotton-spools.webp', tags: ['Cru', 'Multiusos'], desc: 'O fio de todos os dias: resistente, neutro e fácil de combinar com qualquer tecido.', active: true, featured: false },
    { id: 'p5', name: 'Renda de algodão "Orla"', category: 'fitas', price: 7.8, cost: 3.3, stock: 33, img: 'assets/lace.webp', tags: ['3 metros', 'Branco'], desc: 'Renda estreita de algodão para bainhas, cortinas e golas. Vende-se ao metro, cortada à mão.', active: true, featured: true },
    { id: 'p6', name: 'Fita de cetim "Pérola"', category: 'fitas', price: 5.9, cost: 2.2, stock: 37, img: 'assets/lace.webp', tags: ['5 metros', 'Cetim'], desc: 'Fita de cetim em tom pérola, com brilho discreto. Ideal para laços, presentes e acabamentos.', active: true, featured: false },
    { id: 'p7', name: 'Kit de rendas vintage', category: 'fitas', price: 16.5, cost: 7.2, stock: 11, img: 'assets/produto-rendas.webp', tags: ['5 peças', 'Único'], desc: 'Cinco pedaços de renda antiga, escolhidos um a um. Cada kit é diferente — como uma pequena coleção.', active: true, featured: true },
    { id: 'p8', name: 'Botões de madrepérola (12 un.)', category: 'botoes', price: 9.2, cost: 3.9, stock: 22, img: 'assets/produto-botoes.webp', tags: ['12 unidades', 'Madrepérola'], desc: 'Doze botões de madrepérola em tons naturais, com dois furos. Para camisas, vestidos e casacos leves.', active: true, featured: true },
    { id: 'p9', name: 'Lote de botões vintage (50 un.)', category: 'botoes', price: 18, cost: 6.5, stock: 6, img: 'assets/produto-botoes-vintage.webp', tags: ['50 unidades', 'Vintage'], desc: 'Um lote sortido de botões antigos, dos anos 40 aos 80. Uma caixinha de histórias para quem gosta de escolher.', active: true, featured: true },
    { id: 'p10', name: 'Botões de linho "Areia" (6 un.)', category: 'botoes', price: 7.5, cost: 3, stock: 19, img: 'assets/buttons-muted.webp', tags: ['6 unidades', 'Linho'], desc: 'Botões forrados a linho, mate e macio ao toque. Combinam com roupa de casa e peças de verão.', active: true, featured: false },
    { id: 'p11', name: 'Agulhas de tricô em bamboo', category: 'essenciais', price: 12.4, cost: 5.6, stock: 16, img: 'assets/produto-agulhas.webp', tags: ['5 pares', 'Bamboo'], desc: 'Cinco pares de agulhas de bamboo (3 a 8 mm) numa bolsa de pano. Leves e amigas das mãos.', active: true, featured: false },
    { id: 'p12', name: 'Estojo de costura "Ateliê"', category: 'essenciais', price: 24.9, cost: 11.4, stock: 8, img: 'assets/produto-estojo.webp', tags: ['Kit completo', 'Oferta'], desc: 'Tesoura, alfinetes, fita métrica, dedal e agulhas, tudo num estojo de lona. O essencial, arrumado.', active: true, featured: true },
    { id: 'p13', name: 'Tesoura de bordar vintage', category: 'essenciais', price: 15.6, cost: 6.8, stock: 7, img: 'assets/produto-tesoura.webp', tags: ['Peça única', 'Aço'], desc: 'Tesoura antiga de aço, restaurada e afiada. Pequena, precisa e com uma história para contar.', active: true, featured: false },
    { id: 'p14', name: 'Kit "Primeiros pontos"', category: 'essenciais', price: 27.5, cost: 12.8, stock: 10, img: 'assets/knitting-hands.webp', tags: ['Iniciantes', 'Guia incluído'], desc: 'Tudo para aprender a tricotar: lã, agulhas, marcadores e um guia ilustrado com os primeiros pontos.', active: true, featured: true }
  ];

  /* Clientes fictícios: nomes e email de exemplo, mas SEM moradas/telefones
     com aparência real (antes pareciam pessoas de Aveiro). */
  const CUSTOMERS = [
    { name: 'Cliente Exemplo 01', email: 'cliente01@exemplo.pt', phone: '900 000 001', address: 'Morada de exemplo 1', postal: '0000-001', city: 'Aveiro' },
    { name: 'Cliente Exemplo 02', email: 'cliente02@exemplo.pt', phone: '900 000 002', address: 'Morada de exemplo 2', postal: '0000-002', city: 'Aveiro' },
    { name: 'Cliente Exemplo 03', email: 'cliente03@exemplo.pt', phone: '900 000 003', address: 'Morada de exemplo 3', postal: '0000-003', city: 'Águeda' },
    { name: 'Cliente Exemplo 04', email: 'cliente04@exemplo.pt', phone: '900 000 004', address: 'Morada de exemplo 4', postal: '0000-004', city: 'Estarreja' },
    { name: 'Cliente Exemplo 05', email: 'cliente05@exemplo.pt', phone: '900 000 005', address: 'Morada de exemplo 5', postal: '0000-005', city: 'Aveiro' },
    { name: 'Cliente Exemplo 06', email: 'cliente06@exemplo.pt', phone: '900 000 006', address: 'Morada de exemplo 6', postal: '0000-006', city: 'Mealhada' },
    { name: 'Cliente Exemplo 07', email: 'cliente07@exemplo.pt', phone: '900 000 007', address: 'Morada de exemplo 7', postal: '0000-007', city: 'Anadia' },
    { name: 'Cliente Exemplo 08', email: 'cliente08@exemplo.pt', phone: '900 000 008', address: 'Morada de exemplo 8', postal: '0000-008', city: 'Ílhavo' },
    { name: 'Cliente Exemplo 09', email: 'cliente09@exemplo.pt', phone: '900 000 009', address: 'Morada de exemplo 9', postal: '0000-009', city: 'Aveiro' },
    { name: 'Cliente Exemplo 10', email: 'cliente10@exemplo.pt', phone: '900 000 010', address: 'Morada de exemplo 10', postal: '0000-010', city: 'Águeda' },
    { name: 'Cliente Exemplo 11', email: 'cliente11@exemplo.pt', phone: '900 000 011', address: 'Morada de exemplo 11', postal: '0000-011', city: 'Aveiro' },
    { name: 'Cliente Exemplo 12', email: 'cliente12@exemplo.pt', phone: '900 000 012', address: 'Morada de exemplo 12', postal: '0000-012', city: 'Vagos' }
  ];

  const SEED_EXPENSES = [
    { id: 'e1', date: '2026-07-03', description: 'Reposição de algodão — Fiação do Norte', category: 'Compras a fornecedores', amount: 148.5 },
    { id: 'e2', date: '2026-07-16', description: 'Sacos de papel, etiquetas e fita de embrulho', category: 'Embalagens', amount: 46.2 },
    { id: 'e3', date: '2026-07-29', description: 'Portes de envio — CTT', category: 'Transportes e portes', amount: 38.4 },
    { id: 'e4', date: '2026-08-11', description: 'Lote de botões vintage na feira da Rua Direita', category: 'Compras a fornecedores', amount: 95 },
    { id: 'e5', date: '2026-08-24', description: 'Publicidade no Instagram (7 dias)', category: 'Marketing', amount: 25 },
    { id: 'e6', date: '2026-09-08', description: 'Fitas de cetim e renda francesa', category: 'Compras a fornecedores', amount: 112.4 },
    { id: 'e7', date: '2026-09-22', description: 'Portes de envio — CTT', category: 'Transportes e portes', amount: 41.6 },
    { id: 'e8', date: '2026-10-05', description: 'Participação na feira de artesanato de Aveiro', category: 'Feiras e eventos', amount: 60 },
    { id: 'e9', date: '2026-10-19', description: 'Cartões personalizados e carimbo da loja', category: 'Embalagens', amount: 52.8 },
    { id: 'e10', date: '2026-11-02', description: 'Reposição de lã merino', category: 'Compras a fornecedores', amount: 134 },
    { id: 'e11', date: '2026-11-17', description: 'Portes de envio — CTT', category: 'Transportes e portes', amount: 44.9 },
    { id: 'e12', date: '2026-11-28', description: 'Publicidade de Natal no Instagram', category: 'Marketing', amount: 35 },
    { id: 'e13', date: '2026-12-02', description: 'Fita de cetim e sacos de presente (Natal)', category: 'Embalagens', amount: 58.3 }
  ];

  /* gerador determinístico, para que os dados de exemplo sejam sempre iguais */
  function makeRandom(seed) {
    let state = seed >>> 0;
    return function random() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildSeedOrders() {
    const random = makeRandom(20261204);
    const orders = [];
    const start = new Date('2026-07-01T12:00:00').getTime();
    const end = new Date('2026-12-03T12:00:00').getTime();
    const total = 54;

    for (let i = 0; i < total; i += 1) {
      const stamp = start + random() * (end - start);
      const date = new Date(stamp);
      const customer = CUSTOMERS[Math.floor(random() * CUSTOMERS.length)];
      const howMany = 1 + Math.floor(random() * 3);
      const picked = [];
      while (picked.length < howMany) {
        const p = SEED_PRODUCTS[Math.floor(random() * SEED_PRODUCTS.length)];
        if (!picked.some(item => item.id === p.id)) picked.push({ p, qty: 1 + Math.floor(random() * 2) });
      }
      const items = picked.map(({ p, qty }) => ({ productId: p.id, name: p.name, price: p.price, cost: p.cost, qty }));
      const subtotal = round(items.reduce((sum, item) => sum + item.price * item.qty, 0));
      const shipping = subtotal >= 50 ? 0 : 4.9;
      const totalValue = round(subtotal + shipping);
      const ageDays = (end - stamp) / 86400000;
      let status = 'concluida';
      if (ageDays < 3) status = 'nova';
      else if (ageDays < 7) status = 'em preparação';
      else if (ageDays < 13) status = 'enviada';
      const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      orders.push({
        id: 'seed-' + i,
        ref: 'KC-2026-' + String(i + 1).padStart(4, '0'),
        date: iso,
        customer: { name: customer.name, email: customer.email, phone: customer.phone, address: customer.address, postal: customer.postal, city: customer.city },
        items,
        subtotal,
        shipping,
        total: totalValue,
        status,
        payment: status === 'nova' ? 'pendente' : 'pago',
        paymentMethod: ['MB Way', 'Transferência bancária', 'Pagamento na entrega'][Math.floor(random() * 3)],
        notes: '',
        channel: 'online'
      });
    }
    orders.sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
    orders.forEach((order, index) => { order.ref = 'KC-2026-' + String(index + 1).padStart(4, '0'); });
    if (orders.length > 40) {
      orders[3].status = 'cancelada';
      orders[4].payment = 'reembolsado';
    }
    return orders;
  }

  /* A dona NÃO nasce com uma palavra-passe publicada. A primeira pessoa a abrir
     o painel define-a (claimOwner); a partir daí só essa palavra-passe entra. */
  function seedDatabase() {
    const owner = {
      id: 'u-owner',
      name: 'Kikau',
      email: 'kikau@kikaus.pt',
      password: '',
      role: 'dona',
      createdAt: '2026-06-01'
    };
    return {
      version: 3,
      settings: {
        storeName: "Kikau's Retrosaria",
        shipping: 4.9,
        freeShippingFrom: 50,
        ownerEmail: 'kikau@kikaus.pt',
        ownerName: 'Kikau',
        mustChangePassword: true
      },
      users: [owner],
      products: SEED_PRODUCTS.map(product => Object.assign({}, product, { createdAt: '2026-06-15' })),
      orders: buildSeedOrders(),
      expenses: SEED_EXPENSES.map(expense => Object.assign({}, expense)),
      counter: 55,
      seeded: true,
      secrets: { sessionKey: null } // criada de forma assíncrona no arranque
    };
  }

  /* ---------- leitura/escrita da base de dados ---------- */
  let db;
  let dbReady = false;

  /* Empacota a password temporária e a chave de sessão para as mostrar uma só vez. */
  let bootInfo = { tempPassword: null, sessionKey: null, migrated: false };

  function loadFromStorage() {
    try {
      const raw = readRaw(DB_KEY);
      if (!raw) return null;
      const normalized = Sec.normalizeDatabase(JSON.parse(raw));
      if (!normalized.ok) return null;
      return normalized.value;
    } catch (error) {
      return null;
    }
  }

  async function ensureSecrets(database) {
    let changed = false;
    if (!database.secrets) { database.secrets = {}; changed = true; }
    if (!database.secrets.sessionKey && Sec.secureContext) {
      database.secrets.sessionKey = Sec.b64(Sec.randomBytes(32));
      bootInfo.sessionKey = database.secrets.sessionKey;
      changed = true;
    }
    if (changed) save();
  }

  /* Marca as contas cujo hash antigo não pode ser convertido: pedem palavra-passe nova. */
  async function resetUnsupportedHashes(database) {
    let changed = false;
    database.users = database.users.map(user => {
      if (!user.password || user.password.startsWith('pbkdf2$')) return user;
      changed = true;
      return Object.assign({}, user, { password: '', needsPasswordReset: true });
    });
    if (changed) save();
  }

  /* Recupera dados da versão anterior (v2). Os hashes antigos nunca são
     aceites em claro: a conta antiga é marcada para definir palavra-passe nova. */
  async function migrateLegacy(data) {
    const normalized = Sec.normalizeDatabase(data);
    if (!normalized.ok) return null;
    const migrated = normalized.value;
    migrated.users = migrated.users.map(user => Object.assign({}, user, {
      password: user.password.startsWith('pbkdf2$') ? user.password : '',
      needsPasswordReset: !user.password.startsWith('pbkdf2$')
    }));
    migrated.seeded = false;
    return migrated;
  }

  async function initDatabase() {
    let database = loadFromStorage();
    if (!database) {
      const legacyRaw = readRaw(LEGACY_DB_KEY);
      if (legacyRaw) {
        try {
          const legacy = await migrateLegacy(JSON.parse(legacyRaw));
          if (legacy) {
            database = legacy;
            bootInfo.migrated = true;
            removeRaw(LEGACY_DB_KEY);
            removeRaw(LEGACY_SESSION_KEY);
          }
        } catch (error) { /* backup antigo ilegível: segue com demo */ }
      }
    }
    const wasSeededInStorage = Boolean(database);
    if (!database) database = seedDatabase();
    db = database;
    await ensureSecrets(db);
    await resetUnsupportedHashes(db);
    if (!Math.max(0, db.counter || 0)) db.counter = db.orders.length + 1;
    dbReady = true;
    save();
    return { seeded: !wasSeededInStorage };
  }

  function save() {
    try { writeRaw(DB_KEY, JSON.stringify(db)); } catch (error) { /* ignora */ }
  }

  async function ready() {
    if (!dbReady) {
      try {
        await initDatabase();
      } catch (error) {
        // file:// sem Web Crypto: a loja funciona, mas contas/painel ficam indisponíveis.
        if (!db) db = seedDatabase();
        if (!db.secrets) db.secrets = {};
        if (!db.secrets.sessionKey) db.secrets.sessionKey = '';
        dbReady = true;
        bootInfo.insecureContext = true;
      }
    }
    return db;
  }

  /* ---------- sessão assinada ---------- */
  const SESSION_TTL = 8 * 60 * 60 * 1000; // 8 horas
  let cachedSession = null;
  let cachedToken = null;

  async function setSession(payload) {
    if (!db || !db.secrets || !db.secrets.sessionKey) {
      // contexto inseguro: as sessões não podem ser assinadas
      return;
    }
    if (!payload) {
      cachedSession = null;
      cachedToken = null;
      removeRaw(SESSION_KEY);
      emit();
      return;
    }
    const token = await Sec.SESSION.sign(payload, db.secrets.sessionKey);
    cachedSession = payload;
    cachedToken = token;
    writeRaw(SESSION_KEY, token);
    emit();
  }

  async function getSession() {
    if (!db || !db.secrets || !db.secrets.sessionKey) return null;
    const token = (canPersist ? readRaw(SESSION_KEY) : memory[SESSION_KEY]) || '';
    if (!token) return null;
    if (cachedSession && token === cachedToken) {
      if (cachedSession.mode === 'session' && cachedSession.exp && Date.now() > cachedSession.exp) {
        return null;
      }
      return cachedSession;
    }
    const payload = await Sec.SESSION.verify(token, db.secrets.sessionKey);
    if (!payload) return null;
    if (payload.mode === 'session' && payload.exp && Date.now() > payload.exp) return null;
    cachedSession = payload;
    cachedToken = token;
    return payload;
  }

  async function currentUser() {
    if (!db) return null;
    const session = await getSession();
    if (!session) return null;
    const user = db.users.find(item => item.id === session.userId) || null;
    if (!user) return null;
    /* Donas ainda sem palavra-passe definitiva ficam presas ao ecrã de configuração. */
    if (user.role === 'dona' && db.settings.mustChangePassword) {
      return Object.assign({}, user, { passwordSetupRequired: true });
    }
    return user;
  }

  function publicUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      passwordSetupRequired: Boolean(user.passwordSetupRequired)
    };
  }

  /* ---------- carrinho ---------- */
  function readCart() {
    try {
      const raw = readRaw(CART_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  let cart = readCart();

  function saveCart() {
    writeRaw(CART_KEY, JSON.stringify(cart));
    emit();
  }

  /* ---------- eventos ---------- */
  const listeners = [];
  function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); }
  function emit() { listeners.forEach(fn => { try { fn(); } catch (error) { /* ignora */ } }); }

  /* ---------- produtos ---------- */
  function productById(id) { return db.products.find(product => product.id === id) || null; }

  function productList(options) {
    const opts = options || {};
    let list = db.products.slice();
    if (!opts.includeHidden) list = list.filter(product => product.active !== false);
    if (opts.category && opts.category !== 'todas') list = list.filter(product => product.category === opts.category);
    if (opts.query) {
      const words = String(opts.query).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter(Boolean);
      list = list.filter(product => {
        const haystack = (product.name + ' ' + product.desc + ' ' + (product.tags || []).join(' ') + ' ' + CATEGORIES[product.category])
          .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return words.every(word => haystack.includes(word));
      });
    }
    if (opts.sort === 'preco-asc') list.sort((a, b) => a.price - b.price);
    else if (opts.sort === 'preco-desc') list.sort((a, b) => b.price - a.price);
    else if (opts.sort === 'nome') list.sort((a, b) => a.name.localeCompare(b.name, 'pt'));
    else list.sort((a, b) => (Number(b.featured) - Number(a.featured)) || a.name.localeCompare(b.name, 'pt'));
    return list;
  }

  function saveProduct(data) {
    if (data.id && productById(data.id)) {
      const product = productById(data.id);
      Object.assign(product, data, {
        price: round(data.price), cost: round(data.cost),
        stock: Math.max(0, parseInt(data.stock, 10) || 0),
        img: /^(assets|https?:\/\/)[A-Za-z0-9._/:%?&=+-]*$/.test(String(data.img || '')) ? data.img : IMAGES[0]
      });
      save(); emit();
      return product;
    }
    const product = {
      id: uid('p-'),
      name: String(data.name || 'Novo produto').trim().slice(0, 120) || 'Novo produto',
      category: data.category || 'linhas',
      price: round(data.price),
      cost: round(data.cost),
      stock: Math.max(0, parseInt(data.stock, 10) || 0),
      img: /^(assets|https?:\/\/)[A-Za-z0-9._/:%?&=+-]*$/.test(String(data.img || '')) ? data.img : IMAGES[0],
      tags: Array.isArray(data.tags) ? data.tags.slice(0, 12) : String(data.tags || '').split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 12),
      desc: String(data.desc || '').slice(0, 800),
      active: data.active !== false,
      featured: Boolean(data.featured),
      createdAt: todayISO()
    };
    db.products.unshift(product);
    save(); emit();
    return product;
  }

  function removeProduct(id) {
    db.products = db.products.filter(product => product.id !== id);
    save(); emit();
  }

  /* ---------- carrinho (operações) ---------- */
  function cartItems() {
    return cart.map(line => {
      const product = productById(line.id);
      if (!product) return null;
      const qty = Math.min(Math.max(1, line.qty), Math.max(1, product.stock));
      return { product, qty, total: round(product.price * qty) };
    }).filter(Boolean);
  }

  function addToCart(id, qty) {
    const product = productById(id);
    if (!product || product.active === false || product.stock < 1) return { ok: false, error: 'Este artigo está esgotado.' };
    const amount = Math.max(1, parseInt(qty, 10) || 1);
    const line = cart.find(item => item.id === id);
    const nextQty = Math.min((line ? line.qty : 0) + amount, product.stock);
    if (line) line.qty = nextQty;
    else cart.push({ id, qty: nextQty });
    saveCart();
    return { ok: true, qty: nextQty, product };
  }

  function setCartQty(id, qty) {
    const product = productById(id);
    const amount = Math.max(0, parseInt(qty, 10) || 0);
    if (!product || amount === 0) {
      cart = cart.filter(item => item.id !== id);
    } else {
      const line = cart.find(item => item.id === id);
      if (line) line.qty = Math.min(amount, product.stock);
    }
    saveCart();
  }

  function removeFromCart(id) {
    cart = cart.filter(item => item.id !== id);
    saveCart();
  }

  function clearCart() {
    cart = [];
    saveCart();
  }

  function cartCount() {
    return cart.reduce((sum, line) => sum + (line.qty || 0), 0);
  }

  function cartTotals() {
    const items = cartItems();
    const subtotal = round(items.reduce((sum, item) => sum + item.total, 0));
    const settings = db.settings;
    const shipping = items.length === 0 ? 0 : (subtotal >= settings.freeShippingFrom ? 0 : settings.shipping);
    return { items, subtotal, shipping, total: round(subtotal + shipping), count: cartCount() };
  }

  /* ---------- encomendas ---------- */
  /* Data inválida nunca rebenta a ordenação (antes: DoS com date:null). */
  function orderList() {
    return db.orders.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.ref || '').localeCompare(String(a.ref || '')));
  }

  function orderByRef(ref) {
    return db.orders.find(order => order.ref === ref || order.id === ref) || null;
  }

  /* Confirmação pública: um link de encomenda só funciona para quem o recebeu
     (a sessão aberta pertence ao email da compra) ou para a dona. */
  async function orderByRefForViewer(ref) {
    const order = orderByRef(ref);
    if (!order) return { order: null, allowed: false, reason: 'missing' };
    const user = await currentUser();
    if (user && user.role === 'dona') return { order, allowed: true, owner: true };
    if (user && String(user.email).toLowerCase() === String(order.customer.email).toLowerCase()) {
      return { order, allowed: true, owner: false };
    }
    return { order: null, allowed: false, reason: 'forbidden' };
  }

  const PAYMENT_LABELS = { pendente: 'Pendente', pago: 'Pago', reembolsado: 'Reembolsado' };
  const STATUSES = ['nova', 'em preparação', 'enviada', 'concluida', 'cancelada'];
  const STATUS_LABELS = {
    'nova': 'Nova',
    'em preparação': 'Em preparação',
    'enviada': 'Enviada',
    'concluida': 'Concluída',
    'cancelada': 'Cancelada'
  };

  function nextRef() {
    db.counter = (db.counter || 1) + 1;
    return 'KC-' + new Date().getFullYear() + '-' + String(db.counter).padStart(4, '0');
  }

  function createOrder(payload) {
    const items = cartItems().map(item => ({
      productId: item.product.id,
      name: item.product.name,
      price: item.product.price,
      cost: item.product.cost,
      qty: item.qty
    }));
    if (!items.length) return { ok: false, error: 'O carrinho está vazio.' };
    const totals = cartTotals();
    const order = {
      id: uid('o-'),
      ref: nextRef(),
      date: todayISO(),
      createdAt: new Date().toISOString(),
      customer: {
        name: String(payload.name || '').slice(0, 120),
        email: String(payload.email || '').slice(0, 120),
        phone: String(payload.phone || '').slice(0, 40),
        address: String(payload.address || '').slice(0, 200),
        postal: String(payload.postal || '').slice(0, 20),
        city: String(payload.city || '').slice(0, 80)
      },
      items,
      subtotal: totals.subtotal,
      shipping: totals.shipping,
      total: totals.total,
      status: 'nova',
      payment: payload.paymentMethod === 'Pagamento na entrega' ? 'pendente' : 'pago',
      paymentMethod: String(payload.paymentMethod || 'MB Way').slice(0, 40),
      notes: String(payload.notes || '').slice(0, 500),
      channel: 'online'
    };
    db.orders.unshift(order);
    items.forEach(item => {
      const product = productById(item.productId);
      if (product) product.stock = Math.max(0, product.stock - item.qty);
    });
    save();
    clearCart();
    emit();
    return { ok: true, order };
  }

  function updateOrder(ref, patch) {
    const order = db.orders.find(item => item.ref === ref || item.id === ref);
    if (!order) return null;
    const cleaned = {};
    if (STATUSES.indexOf(patch.status) >= 0) cleaned.status = patch.status;
    if (['pendente', 'pago', 'reembolsado'].indexOf(patch.payment) >= 0) cleaned.payment = patch.payment;
    Object.assign(order, cleaned);
    save(); emit();
    return order;
  }

  function removeOrder(ref) {
    db.orders = db.orders.filter(order => order.ref !== ref && order.id !== ref);
    save(); emit();
  }

  /* ---------- gastos ---------- */
  const EXPENSE_CATEGORIES = ['Compras a fornecedores', 'Embalagens', 'Transportes e portes', 'Marketing', 'Feiras e eventos', 'Equipamento', 'Taxas e comissões', 'Outros'];
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const NUMBER = value => (Number.isFinite(Number(value)) ? Number(value) : 0);

  function expenseList() {
    return db.expenses.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }

  function saveExpense(data) {
    const safe = {
      date: DATE_RE.test(String(data.date || '')) ? data.date : todayISO(),
      description: String(data.description || 'Gasto').trim().slice(0, 200),
      category: EXPENSE_CATEGORIES.indexOf(data.category) >= 0 ? data.category : 'Outros',
      amount: Math.max(0, round(NUMBER(data.amount)))
    };
    if (data.id && db.expenses.some(expense => expense.id === data.id)) {
      const expense = db.expenses.find(item => item.id === data.id);
      Object.assign(expense, safe);
      save(); emit();
      return expense;
    }
    const expense = Object.assign({ id: uid('e-') }, safe);
    db.expenses.unshift(expense);
    save(); emit();
    return expense;
  }

  function removeExpense(id) {
    db.expenses = db.expenses.filter(expense => expense.id !== id);
    save(); emit();
  }

  /* ---------- números (tolerantes a campos inválidos) ---------- */
  function orderTotal(order) { return Math.max(0, NUMBER(order.total)); }

  function stats() {
    const valid = db.orders.filter(order => order.status !== 'cancelada');
    const revenue = round(valid.reduce((sum, order) => sum + orderTotal(order), 0));
    const cogs = round(valid.reduce((sum, order) => sum + (Array.isArray(order.items) ? order.items : []).reduce((inner, item) => inner + Math.max(0, NUMBER(item.cost)) * Math.max(0, NUMBER(item.qty)), 0), 0));
    const expenses = round(db.expenses.reduce((sum, expense) => sum + Math.max(0, NUMBER(expense.amount)), 0));
    const gross = round(revenue - cogs);
    const net = round(gross - expenses);
    const pending = db.orders.filter(order => order.status === 'nova' || order.status === 'em preparação').length;
    const units = valid.reduce((sum, order) => sum + (Array.isArray(order.items) ? order.items : []).reduce((inner, item) => inner + Math.max(0, NUMBER(item.qty)), 0), 0);
    return {
      revenue,
      cogs,
      gross,
      expenses,
      net,
      orders: valid.length,
      pending,
      units,
      avgTicket: valid.length ? round(revenue / valid.length) : 0,
      margin: revenue ? Math.round((gross / revenue) * 100) : 0
    };
  }

  function monthSeries(months) {
    const count = Math.max(1, Math.min(36, parseInt(months, 10) || 6));
    const out = [];
    const now = new Date();
    for (let i = count - 1; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const orders = db.orders.filter(order => order.status !== 'cancelada' && String(order.date || '').startsWith(key));
      const revenue = round(orders.reduce((sum, order) => sum + orderTotal(order), 0));
      const expenses = round(db.expenses.filter(expense => String(expense.date || '').startsWith(key)).reduce((sum, expense) => sum + Math.max(0, NUMBER(expense.amount)), 0));
      out.push({
        key,
        label: d.toLocaleDateString('pt-PT', { month: 'short' }).replace('.', ''),
        revenue,
        expenses,
        orders: orders.length,
        profit: round(revenue - expenses)
      });
    }
    return out;
  }

  function topProducts(limit) {
    const map = new Map();
    db.orders.filter(order => order.status !== 'cancelada').forEach(order => {
      (Array.isArray(order.items) ? order.items : []).forEach(item => {
        const entry = map.get(item.productId) || { name: item.name, qty: 0, revenue: 0 };
        entry.qty += Math.max(0, NUMBER(item.qty));
        entry.revenue = round(entry.revenue + Math.max(0, NUMBER(item.price)) * Math.max(0, NUMBER(item.qty)));
        map.set(item.productId, entry);
      });
    });
    return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, limit || 5);
  }

  /* ---------- autenticação ---------- */
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  async function login(email, password) {
    if (!Sec.secureContext) {
      return { ok: false, error: 'Neste modo (ficheiro aberto diretamente) o início de sessão está desativado. Abra o site por http://localhost ou https://.' };
    }
    const clean = String(email || '').trim().toLowerCase();
    const user = db.users.find(item => String(item.email).toLowerCase() === clean);
    if (!user || !user.password || !user.password.startsWith('pbkdf2$')) {
      // mesma latência de uma verificação real: não revela se o email existe
      await sleep(160);
      return { ok: false, error: 'Email ou palavra-passe incorretos.' };
    }
    const ok = await Sec.PASSWORD.verify(password, user.password);
    if (!ok) {
      await sleep(120);
      return { ok: false, error: 'Email ou palavra-passe incorretos.' };
    }
    await setSession({ userId: user.id, role: user.role, mode: 'session', since: Date.now(), exp: Date.now() + SESSION_TTL });
    return { ok: true, user: publicUser(user) };
  }

  async function ownerNeedsSetup() {
    const owner = db.users.find(user => user.role === 'dona');
    return !owner || !owner.password || (Boolean(db.settings.mustChangePassword) && !owner.password);
  }

  /* Primeira configuração da dona: define a palavra-passe antes de qualquer acesso. */
  async function claimOwner(email, password) {
    if (!Sec.secureContext) {
      return { ok: false, error: 'Neste modo (ficheiro aberto diretamente) não é possível definir a palavra-passe. Abra o site por http://localhost ou https://.' };
    }
    if (String(password || '').length < 8) return { ok: false, error: 'A palavra-passe precisa de pelo menos 8 caracteres.' };
    const owner = db.users.find(user => user.role === 'dona');
    if (!owner) return { ok: false, error: 'Conta da dona não encontrada.' };
    if (owner.password) return { ok: false, error: 'Esta conta já tem palavra-passe. Entre normalmente.' };
    const clean = String(email || '').trim().toLowerCase();
    if (clean && clean !== String(owner.email).toLowerCase()) {
      return { ok: false, error: 'Este não é o email associado à loja.' };
    }
    owner.password = await Sec.PASSWORD.create(password);
    db.settings.mustChangePassword = false;
    save();
    await setSession({ userId: owner.id, role: owner.role, mode: 'session', since: Date.now(), exp: Date.now() + SESSION_TTL });
    return { ok: true, user: publicUser(owner) };
  }

  async function register(data) {
    if (!Sec.secureContext) {
      return { ok: false, error: 'Neste modo (ficheiro aberto diretamente) não é possível criar contas. Abra o site por http://localhost ou https://.' };
    }
    const email = String(data.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return { ok: false, error: 'Escreva um email válido.' };
    if (db.users.some(user => String(user.email).toLowerCase() === email)) return { ok: false, error: 'Já existe uma conta com este email.' };
    if (String(data.password || '').length < 8) return { ok: false, error: 'A palavra-passe precisa de pelo menos 8 caracteres.' };
    const password = await Sec.PASSWORD.create(data.password);
    const user = {
      id: uid('u-'),
      name: String(data.name || '').trim().slice(0, 80) || 'Cliente',
      email,
      password,
      role: 'cliente',
      createdAt: todayISO()
    };
    db.users.push(user);
    save();
    await setSession({ userId: user.id, role: user.role, mode: 'session', since: Date.now(), exp: Date.now() + SESSION_TTL });
    return { ok: true, user: publicUser(user) };
  }

  async function logout() {
    await setSession(null);
  }

  async function isDona() {
    const user = await currentUser();
    return Boolean(user && user.role === 'dona');
  }

  async function changePassword(current, next) {
    const user = await currentUser();
    if (!user || user.passwordSetupRequired) return { ok: false, error: 'Precisa de ter sessão iniciada.' };
    if (String(next || '').length < 8) return { ok: false, error: 'A nova palavra-passe precisa de pelo menos 8 caracteres.' };
    const ok = await Sec.PASSWORD.verify(current, user.password);
    if (!ok) return { ok: false, error: 'A palavra-passe atual não está correta.' };
    const record = db.users.find(item => item.id === user.id);
    if (!record) return { ok: false, error: 'Conta não encontrada.' };
    record.password = await Sec.PASSWORD.create(next);
    if (record.role === 'dona') db.settings.mustChangePassword = false;
    save(); emit();
    return { ok: true };
  }

  async function updateProfile(name, email) {
    const user = await currentUser();
    if (!user) return { ok: false, error: 'Precisa de ter sessão iniciada.' };
    const clean = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) return { ok: false, error: 'Escreva um email válido.' };
    if (db.users.some(item => item.id !== user.id && item.email.toLowerCase() === clean)) return { ok: false, error: 'Este email já está a ser usado.' };
    const record = db.users.find(item => item.id === user.id);
    if (!record) return { ok: false, error: 'Conta não encontrada.' };
    record.name = String(name || '').trim().slice(0, 80) || record.name;
    record.email = clean;
    save(); emit();
    return { ok: true };
  }

  /* ---------- definições e dados ---------- */
  function settings() { return db.settings; }

  function saveSettings(patch) {
    Object.assign(db.settings, {
      storeName: String(patch.storeName || '').slice(0, 80) || 'Kikau’s Retrosaria',
      ownerEmail: String(patch.ownerEmail || '').slice(0, 120),
      shipping: Math.max(0, round(NUMBER(patch.shipping))),
      freeShippingFrom: Math.max(0, round(NUMBER(patch.freeShippingFrom)))
    });
    save(); emit();
    return db.settings;
  }

  /* O export deixa de fora users/passwords/settings internas. */
  function exportData() {
    return JSON.stringify({
      version: 3,
      settings: { storeName: db.settings.storeName, shipping: db.settings.shipping, freeShippingFrom: db.settings.freeShippingFrom },
      products: db.products,
      orders: db.orders,
      expenses: db.expenses,
      counter: db.counter
    }, null, 2);
  }

  async function importData(text) {
    const user = await currentUser();
    if (!user || user.role !== 'dona' || user.passwordSetupRequired) {
      return { ok: false, error: 'Só a dona com sessão iniciada pode importar cópias.' };
    }
    try {
      const parsed = JSON.parse(text);
      const normalized = Sec.normalizeDatabase(parsed);
      if (!normalized.ok) return { ok: false, error: normalized.error };
      const value = normalized.value;
      // dados importados não podem trazer contas/sessões nem chaves
      db.products = value.products;
      db.orders = value.orders;
      db.expenses = value.expenses;
      db.settings.storeName = value.settings.storeName;
      db.settings.ownerEmail = value.settings.ownerEmail || db.settings.ownerEmail;
      db.settings.shipping = value.settings.shipping;
      db.settings.freeShippingFrom = value.settings.freeShippingFrom;
      db.counter = Math.max(value.counter, db.orders.length + 1);
      save(); emit();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: 'Não foi possível ler o ficheiro.' };
    }
  }

  async function resetDemo() {
    db = seedDatabase();
    await ensureSecrets(db);
    cart = [];
    saveCart();
    save();
    await setSession(null);
    emit();
    return bootInfo;
  }

  window.Kikaus = {
    persistent: canPersist,
    ready,
    bootInfo: () => bootInfo,
    money, round, escape, fmtDate, todayISO, uid,
    CATEGORIES, STATUSES, STATUS_LABELS, PAYMENT_LABELS, EXPENSE_CATEGORIES, IMAGES,
    settings, saveSettings,
    products: { list: productList, get: productById, save: saveProduct, remove: removeProduct },
    cart: {
      items: cartItems, add: addToCart, setQty: setCartQty, remove: removeFromCart,
      clear: clearCart, count: cartCount, totals: cartTotals
    },
    orders: { list: orderList, get: orderByRef, view: orderByRefForViewer, create: createOrder, update: updateOrder, remove: removeOrder },
    expenses: { list: expenseList, save: saveExpense, remove: removeExpense },
    auth: {
      current: () => currentUser().then(publicUser),
      login, register, logout, isDona, changePassword, updateProfile,
      needsOwnerSetup: ownerNeedsSetup, claimOwner
    },
    stats, monthSeries, topProducts,
    exportData, importData, resetDemo,
    onChange
  };
})();
