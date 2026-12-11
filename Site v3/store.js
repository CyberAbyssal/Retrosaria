'use strict';
/* Kikau's Retrosaria — pequena base de dados da loja.
   Guarda tudo no próprio navegador (localStorage). Sem servidor, sem contas externas. */
(function () {
  const DB_KEY = 'kikaus.db.v2';
  const SESSION_KEY = 'kikaus.session.v2';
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

  function hash(text) {
    const salted = 'kikaus::' + String(text);
    let h = 5381;
    for (let i = 0; i < salted.length; i += 1) h = ((h * 33) ^ salted.charCodeAt(i)) >>> 0;
    return 'k' + h.toString(36);
  }

  function uid(prefix) {
    return prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));
    if (Number.isNaN(d.getTime())) return iso;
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

  const CUSTOMERS = [
    { name: 'Ana Marques', email: 'ana.marques@exemplo.pt', phone: '912 345 678', address: 'Rua do Carmo 18', postal: '3800-101', city: 'Aveiro' },
    { name: 'Rui Pereira', email: 'rui.pereira@exemplo.pt', phone: '934 118 220', address: 'Travessa da Sé 4', postal: '3810-114', city: 'Aveiro' },
    { name: 'Marta Coelho', email: 'marta.coelho@exemplo.pt', phone: '966 442 901', address: 'Rua Direita 77', postal: '3750-112', city: 'Águeda' },
    { name: 'Inês Bastos', email: 'ines.bastos@exemplo.pt', phone: '913 771 552', address: 'Avenida 25 de Abril 9', postal: '3860-201', city: 'Estarreja' },
    { name: 'Sofia Nunes', email: 'sofia.nunes@exemplo.pt', phone: '925 630 187', address: 'Praça do Peixe 3', postal: '3800-245', city: 'Aveiro' },
    { name: 'Tiago Alves', email: 'tiago.alves@exemplo.pt', phone: '938 220 415', address: 'Rua Nova 45', postal: '3050-221', city: 'Mealhada' },
    { name: 'Beatriz Lima', email: 'beatriz.lima@exemplo.pt', phone: '967 118 309', address: 'Largo da Igreja 12', postal: '3780-154', city: 'Anadia' },
    { name: 'Helena Costa', email: 'helena.costa@exemplo.pt', phone: '914 507 663', address: 'Rua do Mercado 21', postal: '3830-503', city: 'Ílhavo' },
    { name: 'Carla Dias', email: 'carla.dias@exemplo.pt', phone: '962 884 170', address: 'Beco das Flores 6', postal: '3800-333', city: 'Aveiro' },
    { name: 'Joana Freitas', email: 'joana.freitas@exemplo.pt', phone: '913 004 528', address: 'Rua da Estação 30', postal: '3750-309', city: 'Águeda' },
    { name: 'Miguel Rocha', email: 'miguel.rocha@exemplo.pt', phone: '936 775 012', address: 'Avenida da Liberdade 88', postal: '3810-140', city: 'Aveiro' },
    { name: 'Patrícia Melo', email: 'patricia.melo@exemplo.pt', phone: '968 339 470', address: 'Rua do Outeiro 15', postal: '3840-312', city: 'Vagos' }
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

  function seedDatabase() {
    return {
      version: 1,
      settings: {
        storeName: "Kikau's Retrosaria",
        shipping: 4.9,
        freeShippingFrom: 50,
        ownerEmail: 'kikau@kikaus.pt',
        ownerName: 'Kikau',
        ownerPassword: hash('kikaus2026')
      },
      users: [
        { id: 'u-owner', name: 'Kikau', email: 'kikau@kikaus.pt', password: hash('kikaus2026'), role: 'dona', createdAt: '2026-06-01' },
        { id: 'u-cliente', name: 'Ana Marques', email: 'ana.marques@exemplo.pt', password: hash('cliente123'), role: 'cliente', createdAt: '2026-07-12' }
      ],
      products: SEED_PRODUCTS.map(product => Object.assign({}, product, { createdAt: '2026-06-15' })),
      orders: buildSeedOrders(),
      expenses: SEED_EXPENSES.map(expense => Object.assign({}, expense)),
      counter: 55,
      seeded: true
    };
  }

  /* ---------- leitura/escrita da base de dados ---------- */
  let db;
  try {
    const raw = readRaw(DB_KEY);
    db = raw ? JSON.parse(raw) : seedDatabase();
  } catch (error) {
    db = seedDatabase();
  }
  if (!db || !Array.isArray(db.products)) db = seedDatabase();

  function save() {
    try { writeRaw(DB_KEY, JSON.stringify(db)); } catch (error) { /* ignora */ }
  }
  save();

  /* ---------- sessão ---------- */
  function getSession() {
    try {
      const raw = readRaw(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function setSession(session) {
    if (session) writeRaw(SESSION_KEY, JSON.stringify(session));
    else removeRaw(SESSION_KEY);
  }

  function currentUser() {
    const session = getSession();
    if (!session) return null;
    return db.users.find(user => user.id === session.userId) || null;
  }

  function publicUser(user) {
    if (!user) return null;
    return { id: user.id, name: user.name, email: user.email, role: user.role };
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
      Object.assign(product, data, { price: round(data.price), cost: round(data.cost), stock: Math.max(0, parseInt(data.stock, 10) || 0) });
      save(); emit();
      return product;
    }
    const product = {
      id: uid('p-'),
      name: String(data.name || 'Novo produto').trim(),
      category: data.category || 'linhas',
      price: round(data.price),
      cost: round(data.cost),
      stock: Math.max(0, parseInt(data.stock, 10) || 0),
      img: data.img || IMAGES[0],
      tags: Array.isArray(data.tags) ? data.tags : String(data.tags || '').split(',').map(tag => tag.trim()).filter(Boolean),
      desc: data.desc || '',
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
  function orderList() {
    return db.orders.slice().sort((a, b) => b.date.localeCompare(a.date) || b.ref.localeCompare(a.ref));
  }

  function orderByRef(ref) {
    return db.orders.find(order => order.ref === ref || order.id === ref) || null;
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
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        address: payload.address,
        postal: payload.postal,
        city: payload.city
      },
      items,
      subtotal: totals.subtotal,
      shipping: totals.shipping,
      total: totals.total,
      status: 'nova',
      payment: payload.paymentMethod === 'Pagamento na entrega' ? 'pendente' : 'pago',
      paymentMethod: payload.paymentMethod,
      notes: payload.notes || '',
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
    Object.assign(order, patch);
    save(); emit();
    return order;
  }

  function removeOrder(ref) {
    db.orders = db.orders.filter(order => order.ref !== ref && order.id !== ref);
    save(); emit();
  }

  /* ---------- gastos ---------- */
  const EXPENSE_CATEGORIES = ['Compras a fornecedores', 'Embalagens', 'Transportes e portes', 'Marketing', 'Feiras e eventos', 'Equipamento', 'Taxas e comissões', 'Outros'];

  function expenseList() {
    return db.expenses.slice().sort((a, b) => b.date.localeCompare(a.date));
  }

  function saveExpense(data) {
    if (data.id && db.expenses.some(expense => expense.id === data.id)) {
      const expense = db.expenses.find(item => item.id === data.id);
      Object.assign(expense, data, { amount: round(data.amount) });
      save(); emit();
      return expense;
    }
    const expense = {
      id: uid('e-'),
      date: data.date || todayISO(),
      description: String(data.description || 'Gasto').trim(),
      category: data.category || 'Outros',
      amount: round(data.amount)
    };
    db.expenses.unshift(expense);
    save(); emit();
    return expense;
  }

  function removeExpense(id) {
    db.expenses = db.expenses.filter(expense => expense.id !== id);
    save(); emit();
  }

  /* ---------- números ---------- */
  function stats() {
    const valid = db.orders.filter(order => order.status !== 'cancelada');
    const revenue = round(valid.reduce((sum, order) => sum + order.total, 0));
    const cogs = round(valid.reduce((sum, order) => sum + order.items.reduce((inner, item) => inner + (item.cost || 0) * item.qty, 0), 0));
    const expenses = round(db.expenses.reduce((sum, expense) => sum + expense.amount, 0));
    const gross = round(revenue - cogs);
    const net = round(gross - expenses);
    const pending = db.orders.filter(order => order.status === 'nova' || order.status === 'em preparação').length;
    const units = valid.reduce((sum, order) => sum + order.items.reduce((inner, item) => inner + item.qty, 0), 0);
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
    const count = months || 6;
    const out = [];
    const now = new Date();
    for (let i = count - 1; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const orders = db.orders.filter(order => order.status !== 'cancelada' && String(order.date).startsWith(key));
      const revenue = round(orders.reduce((sum, order) => sum + order.total, 0));
      const expenses = round(db.expenses.filter(expense => String(expense.date).startsWith(key)).reduce((sum, expense) => sum + expense.amount, 0));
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
      order.items.forEach(item => {
        const entry = map.get(item.productId) || { name: item.name, qty: 0, revenue: 0 };
        entry.qty += item.qty;
        entry.revenue = round(entry.revenue + item.price * item.qty);
        map.set(item.productId, entry);
      });
    });
    return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, limit || 5);
  }

  /* ---------- autenticação ---------- */
  function login(email, password) {
    const clean = String(email || '').trim().toLowerCase();
    const user = db.users.find(item => item.email.toLowerCase() === clean);
    if (!user) return { ok: false, error: 'Não encontrámos nenhuma conta com este email.' };
    if (user.password !== hash(password)) return { ok: false, error: 'A palavra-passe não está correta.' };
    setSession({ userId: user.id, role: user.role, since: Date.now() });
    emit();
    return { ok: true, user: publicUser(user) };
  }

  function register(data) {
    const email = String(data.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Escreva um email válido.' };
    if (db.users.some(user => user.email.toLowerCase() === email)) return { ok: false, error: 'Já existe uma conta com este email.' };
    if (String(data.password || '').length < 6) return { ok: false, error: 'A palavra-passe precisa de pelo menos 6 caracteres.' };
    const user = { id: uid('u-'), name: String(data.name || '').trim() || 'Cliente', email, password: hash(data.password), role: 'cliente', createdAt: todayISO() };
    db.users.push(user);
    save();
    setSession({ userId: user.id, role: user.role, since: Date.now() });
    emit();
    return { ok: true, user: publicUser(user) };
  }

  function logout() {
    setSession(null);
    emit();
  }

  function isOwner() {
    const user = currentUser();
    return Boolean(user && user.role === 'dona');
  }

  function changePassword(current, next) {
    const user = currentUser();
    if (!user) return { ok: false, error: 'Precisa de ter sessão iniciada.' };
    if (user.password !== hash(current)) return { ok: false, error: 'A palavra-passe atual não está correta.' };
    if (String(next || '').length < 6) return { ok: false, error: 'A nova palavra-passe precisa de pelo menos 6 caracteres.' };
    user.password = hash(next);
    if (db.settings.ownerEmail && user.role === 'dona') db.settings.ownerPassword = user.password;
    save(); emit();
    return { ok: true };
  }

  function updateProfile(name, email) {
    const user = currentUser();
    if (!user) return { ok: false, error: 'Precisa de ter sessão iniciada.' };
    const clean = String(email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(clean)) return { ok: false, error: 'Escreva um email válido.' };
    if (db.users.some(item => item.id !== user.id && item.email.toLowerCase() === clean)) return { ok: false, error: 'Este email já está a ser usado.' };
    user.name = String(name || '').trim() || user.name;
    user.email = clean;
    save(); emit();
    return { ok: true };
  }

  /* ---------- definições e dados ---------- */
  function settings() { return db.settings; }

  function saveSettings(patch) {
    Object.assign(db.settings, patch);
    db.settings.shipping = round(db.settings.shipping);
    db.settings.freeShippingFrom = round(db.settings.freeShippingFrom);
    save(); emit();
    return db.settings;
  }

  function exportData() {
    return JSON.stringify({ settings: db.settings, users: db.users, products: db.products, orders: db.orders, expenses: db.expenses, counter: db.counter }, null, 2);
  }

  function importData(text) {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.orders)) return { ok: false, error: 'O ficheiro não parece ser uma cópia de segurança da loja.' };
      db.settings = parsed.settings || db.settings;
      db.users = Array.isArray(parsed.users) ? parsed.users : db.users;
      db.products = parsed.products;
      db.orders = parsed.orders;
      db.expenses = Array.isArray(parsed.expenses) ? parsed.expenses : [];
      db.counter = parsed.counter || db.orders.length + 1;
      save(); emit();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: 'Não foi possível ler o ficheiro.' };
    }
  }

  function resetDemo() {
    db = seedDatabase();
    save();
    cart = [];
    saveCart();
    emit();
  }

  window.Kikaus = {
    persistent: canPersist,
    money, round, escape, hash, fmtDate, todayISO, uid,
    CATEGORIES, STATUSES, STATUS_LABELS, PAYMENT_LABELS, EXPENSE_CATEGORIES, IMAGES,
    settings, saveSettings,
    products: { list: productList, get: productById, save: saveProduct, remove: removeProduct },
    cart: {
      items: cartItems, add: addToCart, setQty: setCartQty, remove: removeFromCart,
      clear: clearCart, count: cartCount, totals: cartTotals
    },
    orders: { list: orderList, get: orderByRef, create: createOrder, update: updateOrder, remove: removeOrder },
    expenses: { list: expenseList, save: saveExpense, remove: removeExpense },
    auth: { current: () => publicUser(currentUser()), login, register, logout, isOwner, changePassword, updateProfile },
    stats, monthSeries, topProducts,
    exportData, importData, resetDemo,
    onChange
  };
})();
