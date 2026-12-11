'use strict';
/* Kikau's Retrosaria — loja: catálogo, produto, carrinho, checkout e conta. */
(function () {
  const S = window.Kikaus;
  if (!S) return;

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => [...(root || document).querySelectorAll(selector)];
  const money = S.money;
  const esc = S.escape;
  const safe = window.KikausSecurity ? window.KikausSecurity.sanitizeHtml : (html => html);
  const icon = (name, cls) => '<svg class="icon ' + (cls || '') + '" aria-hidden="true"><use href="#icon-' + name + '"/></svg>';

  /* ---------------- avisos rápidos ---------------- */
  function toast(message, variant) {
    let stack = $('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      document.body.appendChild(stack);
    }
    const node = document.createElement('div');
    node.className = 'toast' + (variant === 'error' ? ' is-error' : '');
    node.innerHTML = icon(variant === 'error' ? 'close' : 'check') + '<span>' + esc(message) + '</span>';
    stack.appendChild(node);
    window.setTimeout(() => {
      node.style.opacity = '0';
      node.style.transform = 'translateY(8px)';
      node.style.transition = 'opacity .25s, transform .25s';
      window.setTimeout(() => node.remove(), 260);
    }, 2800);
  }

  /* ---------------- contador do carrinho ---------------- */
  function updateBadge() {
    const count = S.cart.count();
    $$('[data-cart-count]').forEach(node => {
      node.textContent = String(count);
      node.hidden = count === 0;
    });
  }
  S.onChange(updateBadge);
  updateBadge();

  /* ---------------- cartões de produto ---------------- */
  function stockLabel(product) {
    if (product.stock < 1) return '<span class="product-stock">Esgotado</span>';
    if (product.stock <= 3) return '<span class="product-stock is-low">Últimas ' + product.stock + ' unidades</span>';
    return '<span class="product-stock">Disponível</span>';
  }

  function productCard(product) {
    const soldOut = product.stock < 1;
    const url = 'produto.html?id=' + encodeURIComponent(product.id);
    const badge = soldOut
      ? '<span class="product-badge is-soldout">Esgotado</span>'
      : (product.featured ? '<span class="product-badge">Escolha da casa</span>' : '');
    return '' +
      '<article class="product-card">' +
        '<a class="product-media" href="' + url + '" aria-label="' + esc(product.name) + '">' +
          '<img src="' + esc(product.img) + '" alt="' + esc(product.name) + '" loading="lazy" width="600" height="640">' +
          badge +
          '<span class="product-quick" aria-hidden="true">' + icon('arrow-up') + '</span>' +
        '</a>' +
        '<div class="product-body">' +
          '<span class="product-cat">' + esc(S.CATEGORIES[product.category] || '') + '</span>' +
          '<h3 class="product-name"><a href="' + url + '">' + esc(product.name) + '</a></h3>' +
          '<p class="product-desc">' + esc(product.desc) + '</p>' +
          '<div class="product-foot"><span class="product-price">' + money(product.price) + '</span>' + stockLabel(product) + '</div>' +
          '<button class="button button-outline add-to-cart" type="button" data-add="' + product.id + '"' + (soldOut ? ' disabled' : '') + '>' +
            (soldOut ? 'Esgotado' : icon('plus') + 'Adicionar') +
          '</button>' +
        '</div>' +
      '</article>';
  }

  function emptyState(title, text, action) {
    return '<div class="empty-state">' + icon('spool', 'value-icon') +
      '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' +
      (action || '') + '</div>';
  }

  /* adicionar ao carrinho em qualquer página */
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-add]');
    if (!button) return;
    event.preventDefault();
    const result = S.cart.add(button.getAttribute('data-add'), button.getAttribute('data-qty') || 1);
    if (!result.ok) { toast(result.error, 'error'); return; }
    updateBadge();
    toast('“' + result.product.name.slice(0, 34) + '” está no carrinho.');
  });

  /* ---------------- página da loja ---------------- */
  function initShop() {
    const grid = $('#shop-grid');
    if (!grid) return;
    const params = new URLSearchParams(window.location.search);
    const state = { category: params.get('categoria') || 'todas', query: params.get('q') || '', sort: 'relevancia' };

    const chips = $('#shop-chips');
    const searchInput = $('#shop-search');
    const sortSelect = $('#shop-sort');
    const countNode = $('#shop-count');

    if (chips) {
      const options = [['todas', 'Tudo']].concat(Object.keys(S.CATEGORIES).map(key => [key, S.CATEGORIES[key]]));
      chips.innerHTML = options.map(([value, label]) =>
        '<button class="chip' + (state.category === value ? ' is-active' : '') + '" type="button" data-category="' + value + '">' + esc(label) + '</button>'
      ).join('');
      chips.addEventListener('click', event => {
        const chip = event.target.closest('[data-category]');
        if (!chip) return;
        state.category = chip.getAttribute('data-category');
        $$('.chip', chips).forEach(node => node.classList.toggle('is-active', node === chip));
        render();
      });
    }

    if (searchInput) {
      searchInput.value = state.query;
      searchInput.addEventListener('input', () => { state.query = searchInput.value; render(); });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', () => { state.sort = sortSelect.value; render(); });
    }

    function render() {
      const products = S.products.list({ category: state.category, query: state.query, sort: state.sort });
      grid.innerHTML = safe(products.map(productCard).join(''));
      if (countNode) countNode.textContent = products.length + (products.length === 1 ? ' artigo' : ' artigos');
      const empty = $('#shop-empty');
      if (empty) empty.hidden = products.length > 0;
      grid.hidden = products.length === 0;
    }

    render();
  }

  /* ---------------- página de produto ---------------- */
  function initProduct() {
    const root = $('#product-detail');
    if (!root) return;
    const id = new URLSearchParams(window.location.search).get('id');
    const product = S.products.get(id) || S.products.list()[0];
    if (!product) {
      root.innerHTML = emptyState('Artigo não encontrado', 'Talvez tenha sido retirado do catálogo. Veja tudo o que está disponível na loja.', '<a class="button button-primary" href="loja.html">Ver a loja ' + icon('arrow') + '</a>');
      return;
    }
    document.title = product.name + ' — Kikau’s Retrosaria';
    const soldOut = product.stock < 1;
    root.innerHTML = '' +
      '<div class="product-gallery">' +
        '<img src="' + esc(product.img) + '" alt="' + esc(product.name) + '" width="900" height="920">' +
        '<p class="product-gallery-note">Fotografia ilustrativa. Peças feitas e escolhidas à mão, em Aveiro.</p>' +
      '</div>' +
      '<div class="product-info">' +
        '<p class="eyebrow">' + esc(S.CATEGORIES[product.category] || '') + '</p>' +
        '<h1>' + esc(product.name) + '</h1>' +
        '<div class="product-price-row"><span class="product-price-lg">' + money(product.price) + '</span>' + stockLabel(product) + '</div>' +
        '<p class="detail-description" style="margin-top:16px">' + esc(product.desc) + '</p>' +
        '<div class="product-tags">' + (product.tags || []).map(tag => '<span>' + esc(tag) + '</span>').join('') + '</div>' +
        '<div class="buy-row">' +
          '<div class="qty-stepper"><button type="button" data-step="-1" aria-label="Diminuir quantidade">−</button>' +
            '<input type="number" id="product-qty" value="1" min="1" max="' + Math.max(1, product.stock) + '" aria-label="Quantidade">' +
            '<button type="button" data-step="1" aria-label="Aumentar quantidade">+</button></div>' +
          '<button class="button button-primary" type="button" id="product-add"' + (soldOut ? ' disabled' : '') + '>' +
            (soldOut ? 'Esgotado' : 'Adicionar ao carrinho ' + icon('arrow')) + '</button>' +
        '</div>' +
        '<p class="buy-note">Portes de ' + money(S.settings().shipping) + ' — grátis em compras a partir de ' + money(S.settings().freeShippingFrom) + '. Envio em 2 a 4 dias úteis.</p>' +
        '<ul class="product-perks" style="list-style:none;padding:0;margin:24px 0 0">' +
          '<li>' + icon('heart') + '<span>Embalado à mão, com fita e um pequeno cartão escrito à mão.</span></li>' +
          '<li>' + icon('needle') + '<span>Dúvidas sobre o fio ou a agulha certa? Escrevemos consigo antes de enviar.</span></li>' +
        '</ul>' +
      '</div>';

    const qtyInput = $('#product-qty', root);
    $$('[data-step]', root).forEach(button => {
      button.addEventListener('click', () => {
        const step = parseInt(button.getAttribute('data-step'), 10);
        const max = Math.max(1, product.stock);
        qtyInput.value = String(Math.min(max, Math.max(1, (parseInt(qtyInput.value, 10) || 1) + step)));
      });
    });
    const addButton = $('#product-add', root);
    if (addButton) {
      addButton.addEventListener('click', () => {
        const qty = Math.max(1, parseInt(qtyInput.value, 10) || 1);
        const result = S.cart.add(product.id, qty);
        if (!result.ok) { toast(result.error, 'error'); return; }
        updateBadge();
        toast('Adicionado ao carrinho.');
      });
    }

    const related = $('#product-related');
    if (related) {
      const others = S.products.list({ category: product.category }).filter(item => item.id !== product.id).slice(0, 3);
      const fallback = S.products.list().filter(item => item.id !== product.id).slice(0, 3);
      const list = others.length ? others : fallback;
      related.innerHTML = safe(list.map(productCard).join(''));
    }
  }

  /* ---------------- carrinho ---------------- */
  function initCart() {
    const root = $('#cart-root');
    if (!root) return;
    const linesNode = $('#cart-lines');
    const emptyNode = $('#cart-empty');
    const layout = $('#cart-layout');
    const checkout = $('#checkout-section');
    const summary = $('#cart-summary');

    S.auth.current().then(user => {
      const nameField = $('#co-name');
      const emailField = $('#co-email');
      if (!user) return;
      if (nameField && !nameField.value) nameField.value = user.name;
      if (emailField && !emailField.value) emailField.value = user.email;
    });

    function lineHTML(item) {
      const product = item.product;
      return '' +
        '<div class="cart-line" data-line="' + product.id + '">' +
          '<a class="cart-line-media" href="produto.html?id=' + encodeURIComponent(product.id) + '">' +
            '<img src="' + esc(product.img) + '" alt="' + esc(product.name) + '">' +
          '</a>' +
          '<div>' +
            '<p class="cart-line-name"><a href="produto.html?id=' + encodeURIComponent(product.id) + '">' + esc(product.name) + '</a></p>' +
            '<p class="cart-line-meta">' + money(product.price) + ' / unidade · ' + esc(S.CATEGORIES[product.category] || '') + '</p>' +
            '<div class="cart-line-controls">' +
              '<div class="qty-stepper">' +
                '<button type="button" data-cart-step="-1" aria-label="Diminuir">−</button>' +
                '<input type="number" value="' + item.qty + '" min="1" max="' + Math.max(1, product.stock) + '" data-cart-qty aria-label="Quantidade de ' + esc(product.name) + '">' +
                '<button type="button" data-cart-step="1" aria-label="Aumentar">+</button>' +
              '</div>' +
              '<button type="button" class="link-quiet" data-cart-remove>Remover</button>' +
            '</div>' +
          '</div>' +
          '<span class="cart-line-total">' + money(item.total) + '</span>' +
        '</div>';
    }

    function render() {
      const totals = S.cart.totals();
      const hasItems = totals.items.length > 0;
      if (linesNode) linesNode.innerHTML = safe(totals.items.map(lineHTML).join(''));
      if (emptyNode) emptyNode.hidden = hasItems;
      if (layout) layout.hidden = !hasItems;
      if (checkout) checkout.hidden = !hasItems;
      const checkoutTotals = $('#checkout-totals');
      if (checkoutTotals && hasItems) {
        checkoutTotals.innerHTML = '' +
          '<div class="summary-row"><span>Subtotal</span><span>' + money(totals.subtotal) + '</span></div>' +
          '<div class="summary-row"><span>Portes</span><span>' + (totals.shipping === 0 ? 'Grátis' : money(totals.shipping)) + '</span></div>' +
          '<div class="summary-row is-total"><span>Total</span><strong>' + money(totals.total) + '</strong></div>';
      }
      if (summary && hasItems) {
        const missing = S.settings().freeShippingFrom - totals.subtotal;
        summary.innerHTML = '' +
          '<h2>Resumo</h2>' +
          '<div class="summary-row"><span>Subtotal</span><span>' + money(totals.subtotal) + '</span></div>' +
          '<div class="summary-row"><span>Portes de envio</span><span>' + (totals.shipping === 0 ? 'Grátis' : money(totals.shipping)) + '</span></div>' +
          (missing > 0
            ? '<span class="shipping-hint">Faltam <strong>' + money(missing) + '</strong> para teres portes grátis.</span>'
            : '<span class="shipping-hint"><strong>Portes grátis</strong> incluídos nesta encomenda.</span>') +
          '<div class="summary-row is-total"><span>Total</span><strong>' + money(totals.total) + '</strong></div>' +
          '<p class="summary-note">Valores com IVA incluído. Pagamento simulado — esta loja é uma demonstração.</p>';
      }
    }

    if (linesNode) {
      linesNode.addEventListener('click', event => {
        const line = event.target.closest('[data-line]');
        if (!line) return;
        const id = line.getAttribute('data-line');
        const input = $('[data-cart-qty]', line);
        const stepButton = event.target.closest('[data-cart-step]');
        if (stepButton) {
          const step = parseInt(stepButton.getAttribute('data-cart-step'), 10);
          S.cart.setQty(id, Math.max(1, (parseInt(input.value, 10) || 1) + step));
          render();
          return;
        }
        if (event.target.closest('[data-cart-remove]')) {
          S.cart.remove(id);
          render();
          toast('Artigo removido do carrinho.');
        }
      });
      linesNode.addEventListener('change', event => {
        const input = event.target.closest('[data-cart-qty]');
        if (!input) return;
        const line = input.closest('[data-line]');
        S.cart.setQty(line.getAttribute('data-line'), parseInt(input.value, 10) || 1);
        render();
      });
    }

    const form = $('#checkout-form');
    if (form) {
      const error = $('#checkout-error');
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (error) error.hidden = true;
        if (!S.cart.count()) {
          toast('O carrinho está vazio.', 'error');
          return;
        }
        const data = new FormData(form);
        const payload = {
          name: String(data.get('name') || '').trim(),
          email: String(data.get('email') || '').trim(),
          phone: String(data.get('phone') || '').trim(),
          address: String(data.get('address') || '').trim(),
          postal: String(data.get('postal') || '').trim(),
          city: String(data.get('city') || '').trim(),
          notes: String(data.get('notes') || '').trim(),
          paymentMethod: String(data.get('payment') || 'MB Way')
        };
        if (payload.name.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.email) || payload.address.length < 4 || !payload.postal || !payload.city) {
          if (error) {
            error.textContent = 'Faltam alguns dados: nome, email, morada, código postal e localidade são obrigatórios.';
            error.hidden = false;
          }
          form.querySelectorAll('input[required]').forEach(field => {
            if (!field.value.trim()) field.style.borderColor = '#c68b76';
          });
          return;
        }
        const result = S.orders.create(payload);
        if (!result.ok) {
          if (error) { error.textContent = result.error; error.hidden = false; }
          return;
        }
        window.location.href = 'encomenda.html?ref=' + encodeURIComponent(result.order.ref);
      });
    }

    S.onChange(render);
    render();
  }

  /* ---------------- conta do cliente ---------------- */
  function initAccount() {
    const root = $('#account-root');
    if (!root) return;
    if (window.KikausSecurity && !window.KikausSecurity.secureContext) {
      const notice = document.createElement('div');
      notice.className = 'notice notice-warn';
      notice.style.marginBlock = '16px';
      notice.innerHTML = '<span><strong>Modo ficheiro.</strong> As contas e o painel precisam de ser abertos por <code>http://localhost</code> ou <code>https://</code>: o browser não expõe criptografia em <code>file://</code>. A loja e o carrinho funcionam normalmente.</span>';
      const view = $('#auth-view');
      if (view) view.prepend(notice);
    }
    const authView = $('#auth-view');
    const accountView = $('#account-view');
    const tabs = $$('[data-auth-tab]');
    const loginForm = $('#login-form');
    const registerForm = $('#register-form');
    const loginMessage = $('#login-message');
    const registerMessage = $('#register-message');

    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        tabs.forEach(node => node.classList.toggle('is-active', node === tab));
        const target = tab.getAttribute('data-auth-tab');
        if (loginForm) loginForm.hidden = target !== 'entrar';
        if (registerForm) registerForm.hidden = target !== 'criar';
      });
    });

    if (loginForm) {
      loginForm.addEventListener('submit', async event => {
        event.preventDefault();
        const data = new FormData(loginForm);
        const result = await S.auth.login(data.get('email'), data.get('password'));
        if (!result.ok) {
          loginMessage.textContent = result.error;
          loginMessage.className = 'form-message is-error';
          loginMessage.hidden = false;
          return;
        }
        loginMessage.hidden = true;
        toast('Bem-vinda de volta, ' + result.user.name.split(' ')[0] + '.');
        await render();
      });
    }

    if (registerForm) {
      registerForm.addEventListener('submit', async event => {
        event.preventDefault();
        const data = new FormData(registerForm);
        if (data.get('password') !== data.get('password2')) {
          registerMessage.textContent = 'As palavras-passe não são iguais.';
          registerMessage.className = 'form-message is-error';
          registerMessage.hidden = false;
          return;
        }
        const result = await S.auth.register({ name: data.get('name'), email: data.get('email'), password: data.get('password') });
        if (!result.ok) {
          registerMessage.textContent = result.error;
          registerMessage.className = 'form-message is-error';
          registerMessage.hidden = false;
          return;
        }
        registerMessage.hidden = true;
        toast('Conta criada. Bem-vinda à retrosaria.');
        await render();
      });
    }

    $$('[data-logout]').forEach(button => {
      button.addEventListener('click', async () => {
        await S.auth.logout();
        toast('Sessão terminada.');
        await render();
      });
    });

    async function render() {
      const user = await S.auth.current();
      if (authView) authView.hidden = Boolean(user);
      if (accountView) accountView.hidden = !user;
      if (!user) return;

      $('#account-name').textContent = user.name;
      $('#account-email').textContent = user.email;
      const initials = user.name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
      const avatar = $('#account-avatar');
      if (avatar) avatar.textContent = initials;

      const ownerBox = $('#account-owner');
      if (ownerBox) ownerBox.hidden = user.role !== 'dona';

      const orders = S.orders.list().filter(order => String(order.customer.email).toLowerCase() === user.email.toLowerCase());
      const list = $('#account-orders');
      if (list) {
        list.innerHTML = orders.length
          ? orders.map(order => '' +
              '<div class="receipt-item" style="align-items:center">' +
                '<div><strong style="font-weight:500">' + esc(order.ref) + '</strong>' +
                  '<small style="display:block;color:#8a917c">' + S.fmtDate(order.date) + ' · ' + order.items.reduce((sum, item) => sum + item.qty, 0) + ' artigo(s)</small>' +
                '</div>' +
                '<div style="display:flex;align-items:center;gap:12px">' +
                  '<span class="status-pill status-' + esc(order.status.replace(/ /g, '-')) + '">' + esc(S.STATUS_LABELS[order.status] || order.status) + '</span>' +
                  '<span class="cell-money">' + money(order.total) + '</span>' +
                  '<a class="link-quiet" href="encomenda.html?ref=' + encodeURIComponent(order.ref) + '">Ver</a>' +
                '</div>' +
              '</div>').join('')
          : '<p class="cell-muted" style="padding-block:14px">Ainda não há encomendas com este email. Quando fizer uma compra, ela aparece aqui.</p>';
      }

      const profileName = $('#profile-name');
      const profileEmail = $('#profile-email');
      if (profileName) profileName.value = user.name;
      if (profileEmail) profileEmail.value = user.email;

      const title = $('#account-greeting');
      if (title) title.textContent = 'Olá, ' + user.name.split(' ')[0] + '.';
    }

    const profileForm = $('#profile-form');
    if (profileForm) {
      profileForm.addEventListener('submit', async event => {
        event.preventDefault();
        const data = new FormData(profileForm);
        const message = $('#profile-message');
        const result = await S.auth.updateProfile(data.get('name'), data.get('email'));
        message.hidden = false;
        message.className = 'form-message ' + (result.ok ? 'is-ok' : 'is-error');
        message.textContent = result.ok ? 'Dados atualizados.' : result.error;
        if (result.ok) await render();
      });
    }

    render();
  }

  /* ---------------- confirmação de encomenda ---------------- */
  async function initReceipt() {
    const root = $('#receipt-root');
    if (!root) return;
    const ref = new URLSearchParams(window.location.search).get('ref');
    const result = ref ? await S.orders.view(ref) : { order: null, allowed: false, reason: 'missing' };
    if (!result.allowed) {
      const notMine = result.reason === 'forbidden';
      root.innerHTML = emptyState(
        notMine ? 'Encomenda privada' : 'Encomenda não encontrada',
        notMine
          ? 'Este link só funciona na conta que fez a compra. Entre com o mesmo email usado no checkout.'
          : 'Confirme o número da encomenda que recebeu por email.',
        (notMine
          ? '<a class="button button-primary" href="conta.html">Entrar na minha conta ' + icon('arrow') + '</a>'
          : '<a class="button button-primary" href="loja.html">Voltar à loja ' + icon('arrow') + '</a>')
      );
      return;
    }
    const order = result.order;
    document.title = order.ref + ' — Kikau’s Retrosaria';
    const steps = ['nova', 'em preparação', 'enviada', 'concluida'];
    const current = steps.indexOf(order.status);
    const cancelled = order.status === 'cancelada';

    root.innerHTML = '' +
      '<div class="receipt-head">' +
        '<div class="seal">' + icon('check') + '</div>' +
        '<h1>Obrigada, ' + esc(order.customer.name.split(' ')[0]) + '.</h1>' +
        '<p>A encomenda <strong>' + esc(order.ref) + '</strong> foi registada. Enviamos a confirmação para ' + esc(order.customer.email) + '.<br>Este é um site de demonstração: nenhum pagamento foi cobrado.</p>' +
      '</div>' +
      '<div class="receipt-card">' +
        '<div class="receipt-head-row">' +
          '<div><span class="eyebrow">ENCOMENDA</span><p class="receipt-ref">' + esc(order.ref) + '</p><p class="cell-muted">' + S.fmtDate(order.date) + '</p></div>' +
          '<div style="text-align:right"><span class="status-pill status-' + esc(String(order.status).replace(/ /g, '-')) + '">' + esc(S.STATUS_LABELS[order.status] || order.status) + '</span>' +
            '<p class="cell-muted" style="margin-top:8px">Pagamento: ' + esc(S.PAYMENT_LABELS[order.payment] || order.payment) + ' · ' + esc(order.paymentMethod || 'MB Way') + '</p></div>' +
        '</div>' +
        '<div class="receipt-items">' +
          order.items.map(item => '<div class="receipt-item"><div>' + esc(item.name) + ' <small>× ' + item.qty + '</small></div><span>' + money(item.price * item.qty) + '</span></div>').join('') +
        '</div>' +
        '<div style="margin-top:16px">' +
          '<div class="summary-row"><span>Subtotal</span><span>' + money(order.subtotal) + '</span></div>' +
          '<div class="summary-row"><span>Portes</span><span>' + (order.shipping === 0 ? 'Grátis' : money(order.shipping)) + '</span></div>' +
          '<div class="summary-row is-total"><span>Total</span><strong>' + money(order.total) + '</strong></div>' +
        '</div>' +
      '</div>' +
      '<div class="receipt-card">' +
        '<div class="receipt-grid">' +
          '<div><h3>Envio</h3><p>' + esc(order.customer.name) + '<br>' + esc(order.customer.address) + '<br>' + esc(order.customer.postal) + ' ' + esc(order.customer.city) + '<br>' + esc(order.customer.phone) + '</p></div>' +
          '<div><h3>Estado</h3><p>' + (cancelled ? 'Esta encomenda foi cancelada. Se precisar de ajuda, fale connosco.' : 'A sua encomenda segue o caminho: nova → em preparação → enviada → concluída.<br><strong>Passo atual: ' + esc(S.STATUS_LABELS[order.status]) + '</strong>.') + '</p></div>' +
        '</div>' +
      '</div>' +
      '<div class="receipt-actions">' +
        '<a class="button button-primary" href="loja.html">Continuar a ver a loja ' + icon('arrow') + '</a>' +
        '<a class="button button-outline" href="conta.html">A minha conta</a>' +
        '<button class="button button-outline" type="button" id="print-order">Imprimir</button>' +
      '</div>';

    const printButton = $('#print-order');
    if (printButton) printButton.addEventListener('click', () => window.print());
  }

  /* ---------------- destaques na página inicial ---------------- */
  function initHomeProducts() {
    const grid = $('#home-products');
    if (!grid) return;
    const list = S.products.list().filter(product => product.featured).slice(0, 4);
    grid.innerHTML = safe((list.length ? list : S.products.list().slice(0, 4)).map(productCard).join(''));
  }

  /* ---------------- arranque ---------------- */
  /* A base de dados é preparada de forma assíncrona (PBKDF2 + chave de sessão). */
  S.ready().then(() => {
    initHomeProducts();
    initShop();
    initProduct();
    initCart();
    initAccount();
    initReceipt().catch(error => console.error(error));
  }).catch(error => console.error(error));
})();
