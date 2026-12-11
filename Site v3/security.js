'use strict';
/* Kikau's Retrosaria — camada de segurança do lado do cliente.
   Não transforma um site estático numa loja segura; fecha as falhas que
   dependem só do código: verificação de integridade da sessão, hashes com
   PBKDF2, palavras-passe temporárias da dona, validação de backups e
   sanitização de HTML. Carregar SEMPRE antes de store.js. */
(function () {
  const C = window.crypto || null;

  /* crypto.subtle só existe em contextos seguros (https, localhost). Com duplo
     clique no ficheiro (file://) alguns browsers não o expõem: nesse caso o site
     funciona em modo degradado (loja e carrinho) e as funções que precisam de
     Web Crypto devolvem erro explícito em vez de rebentar a página. */
  const hasSubtle = Boolean(C && C.subtle && typeof C.subtle.importKey === 'function');
  function requireSubtle() {
    if (hasSubtle) return;
    const error = new Error('Web Crypto indisponível neste contexto (file://). Abra o site por http://localhost ou https://.');
    error.code = 'INSECURE_CONTEXT';
    throw error;
  }

  function b64(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
    return btoa(out);
  }

  function fromB64(text) {
    const raw = atob(String(text || ''));
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  }

  function randomBytes(length) {
    const bytes = new Uint8Array(length);
    C.getRandomValues(bytes);
    return bytes;
  }

  function randomId(length) {
    return b64(randomBytes(length || 16)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  /* ---------- palavras-passe: PBKDF2-SHA-256 ---------- */
  async function derive(password, salt, iterations, bits) {
    requireSubtle();
    const base = await C.subtle.importKey('raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits']);
    const buffer = await C.subtle.deriveBits(
      { name: 'PBKDF2', salt: fromB64(salt), iterations, hash: 'SHA-256' },
      base,
      bits
    );
    return b64(new Uint8Array(buffer));
  }

  const PASSWORD = {
    iterations: 120000,
    bits: 256,
    async create(password) {
      const salt = b64(randomBytes(16));
      const hashValue = await derive(password, salt, PASSWORD.iterations, PASSWORD.bits);
      return 'pbkdf2$' + PASSWORD.iterations + '$' + salt + '$' + hashValue;
    },
    async verify(password, stored) {
      const parts = String(stored || '').split('$');
      if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
      const iterations = parseInt(parts[1], 10);
      if (!(iterations >= 10000)) return false;
      const candidate = await derive(password, parts[2], iterations, PASSWORD.bits);
      return candidate === parts[3];
    }
  };

  /* ---------- integridade da sessão (HMAC) ---------- */
  /* A chave é semeada em db.secrets.sessionKey. Num alojamento estático a chave
     viaja com os dados: isto deteta sessões fabricadas à mão/noutro dispositivo,
     não substitui uma sessão com servidor. */
  function hmacKey(raw) {
    requireSubtle();
    return C.subtle.importKey('raw', fromB64(raw), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  }

  const SESSION = {
    async sign(payload, rawKey) {
      const body = b64(new TextEncoder().encode(JSON.stringify(payload)));
      const key = await hmacKey(rawKey);
      const sig = await C.subtle.sign('HMAC', key, new TextEncoder().encode(body));
      return body + '.' + b64(new Uint8Array(sig));
    },
    async verify(token, rawKey) {
      const parts = String(token || '').split('.');
      if (parts.length !== 2) return null;
      try {
        const key = await hmacKey(rawKey);
        const ok = await C.subtle.verify('HMAC', key, fromB64(parts[1]), new TextEncoder().encode(parts[0]));
        if (!ok) return null;
        const payload = JSON.parse(new TextDecoder().decode(fromB64(parts[0])));
        if (!payload || !payload.userId) return null;
        if (payload.mode === 'session' && Number(payload.exp) && Date.now() > Number(payload.exp)) return null;
        return payload;
      } catch (error) {
        return null;
      }
    }
  };

  /* ---------- validação de backup ---------- */
  const ID_RE = /^[A-Za-z0-9._-]{1,64}$/;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}(T[\d:.]*Z?)?$/;
  const IMG_RE = /^(assets|https?:\/\/)[A-Za-z0-9._/:%?&=+-]*$/;

  function text(value, max) {
    return String(value === undefined || value === null ? '' : value).trim().slice(0, max || 200);
  }

  function number(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function date(value) {
    return typeof value === 'string' && DATE_RE.test(value) ? value : null;
  }

  function idOf(value, prefix) {
    return typeof value === 'string' && ID_RE.test(value) ? value : prefix + randomId(8);
  }

  function imageOf(value) {
    const src = String(value || '');
    return IMG_RE.test(src) ? src : 'assets/cotton-spools.webp';
  }

  /* Normaliza um backup/semeiação: campos de tipo errado são descartados em vez
     de rebentarem o painel (DoS) ou de virarem markup (injeção). */
  function normalizeDatabase(parsed) {
    if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'O ficheiro não parece uma cópia da loja.' };
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.orders)) {
      return { ok: false, error: 'Faltam no ficheiro a lista de produtos ou a de encomendas.' };
    }

    const settingsIn = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
    const settings = {
      storeName: text(settingsIn.storeName, 80) || 'Kikau’s Retrosaria',
      ownerEmail: text(settingsIn.ownerEmail, 120),
      ownerName: text(settingsIn.ownerName, 60) || 'Kikau',
      shipping: Math.max(0, Math.min(1000, number(settingsIn.shipping, 4.9))),
      freeShippingFrom: Math.max(0, Math.min(100000, number(settingsIn.freeShippingFrom, 50))),
      mustChangePassword: settingsIn.mustChangePassword === true,
      initialPassword: settingsIn.initialPassword === true
    };

    const products = parsed.products.slice(0, 500).map(item => {
      const p = item && typeof item === 'object' ? item : {};
      return {
        id: idOf(p.id, 'p-'),
        name: text(p.name, 120) || 'Artigo',
        category: Object.prototype.hasOwnProperty.call({ linhas: 1, fitas: 1, botoes: 1, essenciais: 1 }, p.category) ? p.category : 'linhas',
        price: Math.max(0, number(p.price, 0)),
        cost: Math.max(0, number(p.cost, 0)),
        stock: Math.max(0, Math.floor(number(p.stock, 0))),
        img: imageOf(p.img),
        tags: Array.isArray(p.tags) ? p.tags.slice(0, 12).map(tag => text(tag, 40)) : [],
        desc: text(p.desc, 800),
        active: p.active !== false,
        featured: p.featured === true,
        createdAt: date(p.createdAt) || ''
      };
    });

    const orders = parsed.orders.slice(0, 5000).map(item => {
      const o = item && typeof item === 'object' ? item : {};
      const customer = o.customer && typeof o.customer === 'object' ? o.customer : {};
      const items = Array.isArray(o.items) ? o.items.slice(0, 50).map(line => ({
        productId: typeof line.productId === 'string' ? line.productId : '',
        name: text(line.name, 120),
        price: Math.max(0, number(line.price, 0)),
        cost: Math.max(0, number(line.cost, 0)),
        qty: Math.max(1, Math.floor(number(line.qty, 1)))
      })) : [];
      return {
        id: idOf(o.id, 'o-'),
        ref: text(o.ref, 40) || 'KC-' + new Date().getFullYear() + '-0000',
        date: date(o.date) || '',
        createdAt: date(o.createdAt) || '',
        customer: {
          name: text(customer.name, 120),
          email: text(customer.email, 120),
          phone: text(customer.phone, 40),
          address: text(customer.address, 200),
          postal: text(customer.postal, 20),
          city: text(customer.city, 80)
        },
        items,
        subtotal: Math.max(0, number(o.subtotal, 0)),
        shipping: Math.max(0, number(o.shipping, 0)),
        total: Math.max(0, number(o.total, 0)),
        status: ['nova', 'em preparação', 'enviada', 'concluida', 'cancelada'].indexOf(o.status) >= 0 ? o.status : 'nova',
        payment: ['pendente', 'pago', 'reembolsado'].indexOf(o.payment) >= 0 ? o.payment : 'pendente',
        paymentMethod: text(o.paymentMethod, 40),
        notes: text(o.notes, 500),
        channel: o.channel === 'loja' ? 'loja' : 'online'
      };
    });

    const expenses = (Array.isArray(parsed.expenses) ? parsed.expenses : []).slice(0, 5000).map(item => {
      const e = item && typeof item === 'object' ? item : {};
      return {
        id: idOf(e.id, 'e-'),
        date: date(e.date) || '',
        description: text(e.description, 200) || 'Gasto',
        category: text(e.category, 60) || 'Outros',
        amount: Math.max(0, number(e.amount, 0))
      };
    });

    const users = (Array.isArray(parsed.users) ? parsed.users : []).slice(0, 1000).map(item => {
      const u = item && typeof item === 'object' ? item : {};
      return {
        id: idOf(u.id, 'u-'),
        name: text(u.name, 80) || 'Cliente',
        email: text(u.email, 120).toLowerCase(),
        password: typeof u.password === 'string' ? u.password : '',
        role: u.role === 'dona' ? 'dona' : 'cliente',
        createdAt: date(u.createdAt) || ''
      };
    }).filter(user => user.email);

    const secretsIn = parsed.secrets && typeof parsed.secrets === 'object' ? parsed.secrets : {};
    const secrets = {
      sessionKey: typeof secretsIn.sessionKey === 'string' && secretsIn.sessionKey.length >= 32 ? secretsIn.sessionKey : null
    };

    return {
      ok: true,
      value: {
        version: 3,
        settings,
        users,
        products,
        orders,
        expenses,
        counter: Math.max(parsed.counter ? number(parsed.counter, 1) : 1, 1),
        secrets,
        seeded: parsed.seeded === true
      }
    };
  }

  /* ---------- sanitização de HTML ---------- */
  const TEMPLATE = document.createElement('template');

  /* Devolve uma string HTML onde só sobrevivem elementos/atributos conhecidos.
     Serve de filtro para o `w.onerror` num alojamento estático onde não é
     possível enviar cabeçalhos CSP. */
  function sanitizeHtml(html) {
    TEMPLATE.innerHTML = String(html || '');
    const allowed = new Set(['A', 'BUTTON', 'DIV', 'SPAN', 'P', 'H1', 'H2', 'H3', 'H4', 'UL', 'LI', 'STRONG', 'EM',
      'SMALL', 'BR', 'IMG', 'INPUT', 'LABEL', 'SELECT', 'OPTION', 'TEXTAREA', 'SVG', 'USE', 'SYMBOL', 'PATH', 'CIRCLE',
      'RECT', 'ARTICLE', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'DL', 'DT', 'DD', 'I', 'FORM']);
    const attrs = new Set(['class', 'id', 'href', 'src', 'alt', 'title', 'type', 'value', 'name', 'placeholder', 'width',
      'height', 'loading', 'hidden', 'aria-hidden', 'aria-label', 'aria-labelledby', 'aria-expanded', 'aria-controls',
      'aria-current', 'aria-pressed', 'aria-modal', 'role', 'viewBox', 'd', 'fill', 'stroke', 'stroke-width', 'cx', 'cy',
      'r', 'x', 'y', 'width', 'height', 'rx', 'data-*', 'style', 'for', 'min', 'max', 'step', 'selected', 'disabled',
      'autocomplete', 'novalidate', 'required', 'accept', 'colspan', 'use', 'xlink:href', 'preserveAspectRatio']);

    const walk = node => {
      [...node.childNodes].forEach(child => {
        if (child.nodeType === 3) return; // texto
        if (child.nodeType !== 1) { child.remove(); return; }
        if (!allowed.has(child.tagName.toUpperCase())) { child.remove(); return; }
        [...child.attributes].forEach(attribute => {
          const name = attribute.name.toLowerCase();
          const keep = attrs.has(name) || name.startsWith('data-');
          const safeHref = name !== 'href' && name !== 'src' ? true : !/^\s*(javascript|vbscript|data):/i.test(attribute.value);
          if (!keep || !safeHref) child.removeAttribute(attribute.name);
        });
        walk(child);
      });
    };
    walk(TEMPLATE.content);
    return TEMPLATE.innerHTML;
  }

  window.KikausSecurity = {
    secureContext: hasSubtle,
    requireSubtle,
    randomId,
    randomBytes,
    b64,
    PASSWORD,
    SESSION,
    normalizeDatabase,
    sanitizeHtml
  };
})();
