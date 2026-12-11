'use strict';
/* Kikau's Retrosaria — painel da dona: produtos, encomendas, gastos e lucros. */
(function () {
  const S = window.Kikaus;
  if (!S) return;

  const root = document.getElementById('admin-root');
  if (!root) return;

  const $ = (selector, scope) => (scope || document).querySelector(selector);
  const $$ = (selector, scope) => [...(scope || document).querySelectorAll(selector)];
  const money = S.money;
  const esc = S.escape;
  const safe = window.KikausSecurity ? window.KikausSecurity.sanitizeHtml : (html => html);
  const icon = (name, cls) => '<svg class="icon ' + (cls || '') + '" aria-hidden="true"><use href="#icon-' + name + '"/></svg>';

  const gate = $('#admin-gate');
  const app = $('#admin-app');
  const state = { tab: 'resumo', orderStatus: 'todas', orderQuery: '', productQuery: '' };

  /* ---------------- avisos ---------------- */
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
      node.style.transition = 'opacity .25s'; node.style.opacity = '0';
      window.setTimeout(() => node.remove(), 260);
    }, 2600);
  }

  function modal(html) {
    closeModal();
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.id = 'panel-modal';
    backdrop.innerHTML = '<div class="modal-card" role="dialog" aria-modal="true">' +
      '<button class="icon-button modal-close" type="button" data-close-modal aria-label="Fechar">' + icon('close') + '</button>' + html + '</div>';
    document.body.appendChild(backdrop);
    document.body.classList.add('modal-open');
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop || event.target.closest('[data-close-modal]')) closeModal();
    });
    return backdrop;
  }

  function closeModal() {
    const existing = $('#panel-modal');
    if (existing) existing.remove();
    document.body.classList.remove('modal-open');
  }

  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });

  /* ---------------- entrada / saída ---------------- */
  function renderGate() {
    if (!gate) return;
    gate.innerHTML = '' +
      '<div class="gate-card">' +
        '<div class="gate-mark">' + icon('needle') + '</div>' +
        '<p class="eyebrow" style="margin-top:14px">ÁREA RESERVADA</p>' +
        '<h1>Painel da loja</h1>' +
        '<p>Só a dona da retrosaria entra aqui. É daqui que se adicionam produtos, se acompanham as encomendas e se veem os lucros.</p>' +
        '<form id="gate-form" novalidate>' +
          '<div class="field" style="margin-bottom:12px"><label for="gate-email">Email</label><input id="gate-email" name="email" type="email" autocomplete="username" placeholder="kikau@kikaus.pt" required></div>' +
          '<div class="field" style="margin-bottom:14px"><label for="gate-password">Palavra-passe</label><input id="gate-password" name="password" type="password" autocomplete="current-password" placeholder="••••••••" required></div>' +
          '<button class="button button-primary" type="submit" style="width:100%">Entrar no painel ' + icon('arrow') + '</button>' +
          '<p class="form-message is-error" id="gate-message" hidden></p>' +
        '</form>' +
        '<div class="notice notice-info" style="margin-top:16px"><span>Esta é uma demonstração guardada neste navegador. A palavra-passe da dona não vem publicada: define-se no primeiro acesso.</span></div>' +
        '<p class="gate-back"><a class="link-quiet" href="index.html">← Voltar ao site</a></p>' +
      '</div>';

    $('#gate-form').addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(event.target);
      const message = $('#gate-message');
      const result = await S.auth.login(data.get('email'), data.get('password'));
      if (!result.ok) {
        message.textContent = result.error;
        message.hidden = false;
        return;
      }
      if (result.user.role !== 'dona') {
        message.textContent = 'Esta conta é de cliente. Entre com a conta da dona da loja.';
        message.hidden = false;
        await S.auth.logout();
        return;
      }
      if (result.user.passwordSetupRequired) {
        message.textContent = 'A loja ainda não tem palavra-passe definida. Use “Primeiro acesso”.';
        message.hidden = false;
        return;
      }
      message.hidden = true;
      await bootPanel();
    });
  }

  /* Primeiro acesso: cria a palavra-passe da dona (não há password publicada). */
  function renderClaim() {
    if (!gate) return;
    gate.innerHTML = '' +
      '<div class="gate-card">' +
        '<div class="gate-mark">' + icon('needle') + '</div>' +
        '<p class="eyebrow" style="margin-top:14px">PRIMEIRO ACESSO</p>' +
        '<h1>Definir palavra-passe</h1>' +
        '<p>Esta loja ainda não tem palavra-passe da dona. Escolha uma agora (mínimo 8 caracteres). Só quem a souber entra no painel a partir daqui.</p>' +
        '<form id="claim-form" novalidate>' +
          '<div class="field" style="margin-bottom:12px"><label for="claim-email">Email da loja</label><input id="claim-email" name="email" type="email" value="kikau@kikaus.pt" autocomplete="username" required></div>' +
          '<div class="field" style="margin-bottom:12px"><label for="claim-password">Nova palavra-passe</label><input id="claim-password" name="password" type="password" autocomplete="new-password" minlength="8" required></div>' +
          '<div class="field" style="margin-bottom:14px"><label for="claim-password2">Repetir palavra-passe</label><input id="claim-password2" name="password2" type="password" autocomplete="new-password" minlength="8" required></div>' +
          '<button class="button button-primary" type="submit" style="width:100%">Guardar e entrar ' + icon('arrow') + '</button>' +
          '<p class="form-message is-error" id="claim-message" hidden></p>' +
        '</form>' +
        '<p class="gate-back"><a class="link-quiet" href="index.html">← Voltar ao site</a></p>' +
      '</div>';

    $('#claim-form').addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(event.target);
      const message = $('#claim-message');
      if (data.get('password') !== data.get('password2')) {
        message.textContent = 'As palavras-passe não coincidem.';
        message.hidden = false;
        return;
      }
      const result = await S.auth.claimOwner(data.get('email'), data.get('password'));
      if (!result.ok) {
        message.textContent = result.error;
        message.hidden = false;
        return;
      }
      await bootPanel();
    });
  }

  async function bootPanel() {
    if (window.KikausSecurity && !window.KikausSecurity.secureContext) {
      if (gate) {
        gate.hidden = false;
        gate.innerHTML = '<div class="gate-card">' +
          '<div class="gate-mark">' + icon('needle') + '</div>' +
          '<p class="eyebrow" style="margin-top:14px">ABERTURA SEGURA NECESSÁRIA</p>' +
          '<h1>Painel indisponível</h1>' +
          '<p>Está a abrir o site diretamente do ficheiro (<code>file://</code>). Nesse modo o browser não permite as funções de criptografia que protegem o painel.</p>' +
          '<p>Abra o site através de um servidor local — por exemplo <code>npx serve</code> ou <code>python3 -m http.server</code> — e use <code>http://localhost</code>. A loja/carrinho continuam a funcionar sem isso.</p>' +
          '<p class="gate-back"><a class="link-quiet" href="index.html">← Voltar ao site</a></p>' +
          '</div>';
      }
      if (app) app.hidden = true;
      return;
    }
    const user = await S.auth.current();
    if (!user || user.role !== 'dona') {
      if (gate) gate.hidden = false;
      if (app) app.hidden = true;
      if (await S.auth.needsOwnerSetup()) renderClaim();
      else renderGate();
      return;
    }
    if (user.passwordSetupRequired) {
      if (gate) gate.hidden = false;
      if (app) app.hidden = true;
      renderClaim();
      return;
    }
    if (gate) gate.hidden = true;
    if (app) app.hidden = false;
    await renderShell();
    renderTab();
  }

  /* ---------------- estrutura ---------------- */
  async function renderShell() {
    const user = (await S.auth.current()) || { name: 'Kikau', email: '' };
    const pending = S.orders.list().filter(order => order.status === 'nova').length;
    const initials = user.name.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
    const tabs = [
      ['resumo', 'Resumo', 'flower', ''],
      ['produtos', 'Produtos', 'spool', ''],
      ['encomendas', 'Encomendas', 'copy', pending ? String(pending) : ''],
      ['gastos', 'Gastos', 'button', ''],
      ['definicoes', 'Definições', 'heart', '']
    ];

    app.innerHTML = '' +
      '<div class="container">' +
        '<div class="panel-head">' +
          '<div><p class="eyebrow">' + esc(S.settings().storeName || 'Kikau’s Retrosaria') + ' · ÁREA DA DONA</p>' +
            '<h1>Olá, ' + esc(user.name.split(' ')[0]) + '.</h1></div>' +
          '<div class="panel-head-right">' +
            '<a class="button button-outline" href="loja.html" style="min-height:41px;padding:9px 15px;font-size:11px">Ver a loja ' + icon('arrow-up') + '</a>' +
            '<div class="panel-user"><span class="panel-avatar">' + esc(initials) + '</span><span>' + esc(user.name) + '<small>' + esc(user.email) + '</small></span></div>' +
            '<button class="mini-btn" type="button" data-panel-logout aria-label="Terminar sessão" title="Terminar sessão">' + icon('logout') + '</button>' +
          '</div>' +
        '</div>' +
        (!S.persistent ? '<div class="notice notice-warn" style="margin-bottom:16px">' + icon('close') + '<span><strong>Modo demonstração.</strong> Este navegador está a bloquear o armazenamento local (acontece nas pré-visualizações). As alterações funcionam, mas não ficam guardadas entre páginas. Abra o site a partir dos ficheiros para guardar tudo.</span></div>' : '') +
        '<div class="panel-shell">' +
          '<aside class="panel-side" aria-label="Secções do painel">' +
            tabs.map(([key, label, ico, count]) =>
              '<button class="panel-tab' + (state.tab === key ? ' is-active' : '') + '" type="button" data-tab="' + key + '">' +
                icon(ico) + '<span>' + label + '</span>' + (count ? '<span class="tab-count">' + count + '</span>' : '') + '</button>'
            ).join('') +
            '<div class="panel-side-footer"><a class="panel-tab" href="index.html">' + icon('arrow') + '<span>Site público</span></a></div>' +
          '</aside>' +
          '<div class="panel-main" id="panel-main"></div>' +
        '</div>' +
      '</div>';

    $$('[data-tab]', app).forEach(button => {
      button.addEventListener('click', () => {
        state.tab = button.getAttribute('data-tab');
        $$('[data-tab]', app).forEach(node => node.classList.toggle('is-active', node === button));
        renderTab();
      });
    });
    const logout = $('[data-panel-logout]', app);
    if (logout) logout.addEventListener('click', () => { S.auth.logout(); window.location.reload(); });
  }

  function renderTab() {
    const main = $('#panel-main');
    if (!main) return;
    if (state.tab === 'produtos') renderProducts(main);
    else if (state.tab === 'encomendas') renderOrders(main);
    else if (state.tab === 'gastos') renderExpenses(main);
    else if (state.tab === 'definicoes') renderSettings(main).catch(error => console.error(error));
    else renderOverview(main);
  }

  /* ---------------- resumo ---------------- */
  function chartHTML(series) {
    const max = Math.max.apply(null, series.map(item => Math.max(item.revenue, item.expenses)).concat([10]));
    const bars = series.map((item, index) => {
      const heightRevenue = Math.max(2, Math.round((item.revenue / max) * 100));
      const heightExpense = Math.max(2, Math.round((item.expenses / max) * 100));
      const isLast = index === series.length - 1;
      return '<div class="chart-col" title="' + item.label + ': receita ' + money(item.revenue) + ' · gastos ' + money(item.expenses) + '">' +
        '<div class="chart-bars-inner">' +
          '<div class="chart-bar chart-bar-revenue' + (isLast ? ' is-today' : '') + '" style="height:' + heightRevenue + '%"></div>' +
          '<div class="chart-bar chart-bar-expense" style="height:' + heightExpense + '%"></div>' +
        '</div></div>';
    }).join('');
    const labels = series.map(item => '<span>' + esc(item.label) + '</span>').join('');
    return '<div class="chart">' +
      '<div class="chart-legend"><span><i class="legend-revenue"></i>Receita</span><span><i class="legend-expense"></i>Gastos</span></div>' +
      '<div class="chart-bars">' + bars + '</div>' +
      '<div class="chart-labels">' + labels + '</div>' +
      '<div class="chart-foot"><span>Últimos ' + series.length + ' meses</span><span>Máximo: ' + money(max) + '</span></div>' +
    '</div>';
  }

  function ordersTable(orders) {
    if (!orders.length) return '<p class="cell-muted" style="padding-block:16px">Sem encomendas nesta vista.</p>';
    return '<div class="table-scroll"><table class="data-table"><thead><tr>' +
      '<th>Encomenda</th><th>Data</th><th>Cliente</th><th>Artigos</th><th>Total</th><th>Estado</th><th></th>' +
      '</tr></thead><tbody>' + orders.map(order => {
        const units = order.items.reduce((sum, item) => sum + item.qty, 0);
        return '<tr>' +
          '<td><strong style="font-weight:500">' + esc(order.ref) + '</strong></td>' +
          '<td class="cell-muted">' + S.fmtDate(order.date) + '</td>' +
          '<td>' + esc(order.customer.name) + '</td>' +
          '<td class="cell-muted">' + units + '</td>' +
          '<td class="cell-money">' + money(order.total) + '</td>' +
          '<td><span class="status-pill status-' + esc(order.status.replace(/ /g, '-')) + '">' + esc(S.STATUS_LABELS[order.status] || order.status) + '</span></td>' +
          '<td class="cell-actions"><button class="mini-btn" type="button" data-order-view="' + esc(order.ref) + '" aria-label="Ver encomenda">' + icon('arrow') + '</button></td>' +
        '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function renderOverview(main) {
    const stats = S.stats();
    const series = S.monthSeries(6);
    const orders = S.orders.list();
    const lowStock = S.products.list({ includeHidden: true }).filter(product => product.stock <= 3);
    const top = S.topProducts(5);
    const maxTop = top.length ? top[0].qty : 1;

    main.innerHTML = safe('' +
      '<div class="kpi-grid">' +
        '<div class="kpi"><span class="kpi-label">' + icon('spool') + 'Receita total</span><span class="kpi-value">' + money(stats.revenue) + '</span><span class="kpi-note">' + stats.orders + ' encomendas válidas</span></div>' +
        '<div class="kpi"><span class="kpi-label">' + icon('flower') + 'Lucro bruto</span><span class="kpi-value">' + money(stats.gross) + '</span><span class="kpi-note">Margem de ' + stats.margin + '% sobre a receita</span></div>' +
        '<div class="kpi"><span class="kpi-label">' + icon('copy') + 'Gastos</span><span class="kpi-value">' + money(stats.expenses) + '</span><span class="kpi-note">' + S.expenses.list().length + ' gastos registados</span></div>' +
        '<div class="kpi is-accent' + (stats.net < 0 ? ' is-negative' : '') + '"><span class="kpi-label">' + icon('heart') + 'Lucro líquido</span><span class="kpi-value">' + money(stats.net) + '</span><span class="kpi-note">Receita − custo dos produtos − gastos</span></div>' +
      '</div>' +

      '<div class="panel-grid-2">' +
        '<div class="panel-card"><div class="panel-card-head"><div><h2>Receita e gastos</h2><p>Como está a correr cada mês.</p></div></div>' + chartHTML(series) + '</div>' +
        '<div class="panel-card"><div class="panel-card-head"><div><h2>Em números</h2><p>O retrato rápido da loja.</p></div></div>' +
          '<dl class="detail-list" style="margin:0">' +
            '<div><dt>Ticket médio</dt><dd>' + money(stats.avgTicket) + '</dd></div>' +
            '<div><dt>Artigos vendidos</dt><dd>' + stats.units + '</dd></div>' +
            '<div><dt>Custo dos produtos vendidos</dt><dd>' + money(stats.cogs) + '</dd></div>' +
            '<div><dt>Por processar</dt><dd>' + stats.pending + ' encomendas</dd></div>' +
            '<div><dt>Stock baixo</dt><dd>' + lowStock.length + ' artigos</dd></div>' +
            '<div><dt>Produtos ativos</dt><dd>' + S.products.list().length + '</dd></div>' +
          '</dl>' +
          '<div style="margin-top:16px">' + (lowStock.length
            ? '<div class="notice notice-warn">' + icon('close') + '<span><strong>Repor stock:</strong> ' + lowStock.slice(0, 4).map(product => esc(product.name) + ' (' + product.stock + ')').join(', ') + (lowStock.length > 4 ? ' e mais.' : '.') + '</span></div>'
            : '<div class="notice notice-info">' + icon('check') + '<span>Todo o catálogo tem stock saudável.</span></div>') + '</div>' +
        '</div>' +
      '</div>' +

      '<div class="panel-grid-2">' +
        '<div class="panel-card"><div class="panel-card-head"><div><h2>Últimas encomendas</h2><p>As cinco mais recentes.</p></div>' +
          '<button class="button button-outline" type="button" data-jump="encomendas" style="min-height:34px;padding:6px 12px;font-size:10.5px">Ver todas</button></div>' +
          ordersTable(orders.slice(0, 5)) + '</div>' +
        '<div class="panel-card"><div class="panel-card-head"><div><h2>Mais vendidos</h2><p>Por unidades vendidas.</p></div></div>' +
          (top.length ? top.map(item =>
            '<div style="margin-bottom:13px"><div style="display:flex;justify-content:space-between;gap:12px;font-size:11.5px;margin-bottom:5px"><span>' + esc(item.name) + '</span><span class="cell-muted">' + item.qty + ' un.</span></div>' +
            '<div style="height:5px;border-radius:3px;background:#eceee0"><div style="height:5px;border-radius:3px;background:#8d9b74;width:' + Math.round((item.qty / maxTop) * 100) + '%"></div></div></div>'
          ).join('') : '<p class="cell-muted">Ainda sem vendas registadas.</p>') +
        '</div>' +
      '</div>');

    $$('[data-order-view]', main).forEach(button => button.addEventListener('click', () => openOrder(button.getAttribute('data-order-view'))));
    $$('[data-jump]', main).forEach(button => button.addEventListener('click', () => {
      state.tab = button.getAttribute('data-jump');
      $$('[data-tab]', app).forEach(node => node.classList.toggle('is-active', node.getAttribute('data-tab') === state.tab));
      renderTab();
    }));
  }

  /* ---------------- produtos ---------------- */
  function renderProducts(main) {
    const query = state.productQuery;
    const products = S.products.list({ includeHidden: true, query });
    main.innerHTML = safe('' +
      '<div class="panel-card"><div class="panel-card-head">' +
        '<div><h2>Produtos</h2><p>' + S.products.list({ includeHidden: true }).length + ' artigos no catálogo · ' + S.products.list().length + ' visíveis na loja</p></div>' +
        '<div style="display:flex;gap:9px;flex-wrap:wrap">' +
          '<span class="inline-search">' + icon('search') + '<input type="search" id="product-search" placeholder="Procurar produto" value="' + esc(query) + '"></span>' +
          '<button class="button button-primary" type="button" id="new-product" style="min-height:40px;padding:9px 15px;font-size:11px">' + icon('plus') + 'Novo produto</button>' +
        '</div>' +
      '</div>' +
      (products.length ? '<div class="table-scroll"><table class="data-table"><thead><tr>' +
        '<th>Produto</th><th>Categoria</th><th>Venda</th><th>Custo</th><th>Margem</th><th>Stock</th><th>Estado</th><th></th>' +
        '</tr></thead><tbody>' + products.map(product => {
          const margin = product.price - product.cost;
          const percent = product.price ? Math.round((margin / product.price) * 100) : 0;
          return '<tr>' +
            '<td><div class="cell-product"><span class="cell-thumb"><img src="' + esc(product.img) + '" alt=""></span><span><strong>' + esc(product.name) + '</strong><small>' + esc(product.id) + '</small></span></div></td>' +
            '<td class="cell-muted">' + esc(S.CATEGORIES[product.category] || product.category) + '</td>' +
            '<td class="cell-money">' + money(product.price) + '</td>' +
            '<td class="cell-muted">' + money(product.cost) + '</td>' +
            '<td class="cell-muted">' + money(margin) + ' <span style="opacity:.7">(' + percent + '%)</span></td>' +
            '<td class="' + (product.stock <= 3 ? 'stock-low' : '') + '">' + product.stock + '</td>' +
            '<td>' + (product.active === false ? '<span class="tag-mini">Oculto</span>' : (product.featured ? '<span class="tag-mini">Destaque</span>' : '<span class="tag-mini">Visível</span>')) + '</td>' +
            '<td class="cell-actions">' +
              '<button class="mini-btn" type="button" data-product-edit="' + esc(product.id) + '" aria-label="Editar" title="Editar">' + icon('pencil') + '</button>' +
              '<button class="mini-btn is-danger" type="button" data-product-delete="' + esc(product.id) + '" aria-label="Eliminar" title="Eliminar">' + icon('trash') + '</button>' +
            '</td>' +
          '</tr>';
        }).join('') + '</tbody></table></div>'
        : '<p class="cell-muted" style="padding-block:16px">Não há produtos com esse nome.</p>') +
      '</div>');

    const search = $('#product-search');
    if (search) {
      search.addEventListener('input', () => {
        state.productQuery = search.value;
        const caret = search.selectionStart;
        renderTab();
        const next = $('#product-search');
        if (next) { next.focus(); next.setSelectionRange(caret, caret); }
      });
    }
    $('#new-product').addEventListener('click', () => openProductForm(null));
    $$('[data-product-edit]', main).forEach(button => button.addEventListener('click', () => openProductForm(button.getAttribute('data-product-edit'))));
    $$('[data-product-delete]', main).forEach(button => button.addEventListener('click', async () => {
      const product = S.products.get(button.getAttribute('data-product-delete'));
      if (!product) return;
      if (window.confirm('Eliminar “' + product.name + '” do catálogo? Esta ação não pode ser anulada.')) {
        S.products.remove(product.id);
        toast('Produto eliminado.');
        renderTab();
      }
    }));
  }

  function openProductForm(id) {
    const product = id ? S.products.get(id) : null;
    const categories = Object.keys(S.CATEGORIES).map(key =>
      '<option value="' + key + '"' + (product && product.category === key ? ' selected' : '') + '>' + esc(S.CATEGORIES[key]) + '</option>'
    ).join('');
    const imageOptions = S.IMAGES.map(src => '<option value="' + src + '">' + src.replace('assets/', '') + '</option>').join('');

    modal('' +
      '<h2>' + (product ? 'Editar produto' : 'Novo produto') + '</h2>' +
      '<p>Preencha os campos e guarde. O produto aparece logo na loja.</p>' +
      '<form id="product-form">' +
        '<div class="form-grid">' +
          '<div class="field is-wide"><label for="pf-name">Nome do produto</label><input id="pf-name" name="name" required value="' + esc(product ? product.name : '') + '" placeholder="Ex.: Novelos de algodão&quot;Aveiro&quot;"></div>' +
          '<div class="field"><label for="pf-category">Categoria</label><select id="pf-category" name="category">' + categories + '</select></div>' +
          '<div class="field"><label for="pf-stock">Stock</label><input id="pf-stock" name="stock" type="number" min="0" step="1" value="' + (product ? Math.max(0, parseInt(product.stock, 10) || 0) : 10) + '"></div>' +
          '<div class="field"><label for="pf-price">Preço de venda (€)</label><input id="pf-price" name="price" type="number" min="0" step="0.05" required value="' + (product ? Number(product.price) || 0 : '') + '" placeholder="14.90"></div>' +
          '<div class="field"><label for="pf-cost">Custo de compra (€)</label><input id="pf-cost" name="cost" type="number" min="0" step="0.05" value="' + (product ? Number(product.cost) || 0 : '') + '" placeholder="7.40"><span class="field-help">Para calcular o lucro de cada venda.</span></div>' +
          '<div class="field is-wide"><label for="pf-desc">Descrição</label><textarea id="pf-desc" name="desc" placeholder="Conte a história deste artigo...">' + esc(product ? product.desc : '') + '</textarea></div>' +
          '<div class="field is-wide"><label for="pf-tags">Etiquetas (separadas por vírgula)</label><input id="pf-tags" name="tags" value="' + esc(product ? (product.tags || []).join(', ') : '') + '" placeholder="Algodão, 100 g"></div>' +
          '<div class="field is-wide"><label for="pf-img">Imagem</label><select id="pf-img-select">' + imageOptions + '</select><input id="pf-img" name="img" style="margin-top:7px" value="' + esc(product ? product.img : S.IMAGES[0]) + '" placeholder="assets/minha-foto.webp"><span class="field-help">Escolha uma das imagens ou escreva o caminho de outra (ex.: assets/foto.webp).</span></div>' +
          '<div class="field is-wide"><label class="checkline"><input type="checkbox" name="active"' + (!product || product.active !== false ? ' checked' : '') + '> Visível na loja</label>' +
            '<label class="checkline"><input type="checkbox" name="featured"' + (product && product.featured ? ' checked' : '') + '> Destacar na loja</label></div>' +
        '</div>' +
        '<p class="form-message is-error" id="product-message" hidden></p>' +
        '<div class="form-actions"><button class="button button-primary" type="submit">' + (product ? 'Guardar alterações' : 'Adicionar produto') + ' ' + icon('arrow') + '</button>' +
          '<button class="button button-outline" type="button" data-close-modal>Cancelar</button></div>' +
      '</form>');

    const form = $('#product-form');
    const select = $('#pf-img-select');
    const text = $('#pf-img');
    if (product) select.value = product.img;
    select.addEventListener('change', () => { text.value = select.value; });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(form);
      const name = String(data.get('name') || '').trim();
      const price = parseFloat(data.get('price'));
      const message = $('#product-message');
      if (name.length < 2) { message.textContent = 'Dê um nome ao produto.'; message.hidden = false; return; }
      if (!(price >= 0)) { message.textContent = 'Indique um preço de venda válido.'; message.hidden = false; return; }
      S.products.save({
        id: product ? product.id : undefined,
        name,
        category: data.get('category'),
        price,
        cost: parseFloat(data.get('cost')) || 0,
        stock: parseInt(data.get('stock'), 10) || 0,
        desc: String(data.get('desc') || '').trim(),
        tags: String(data.get('tags') || ''),
        img: String(data.get('img') || '').trim() || S.IMAGES[0],
        active: data.get('active') === 'on',
        featured: data.get('featured') === 'on'
      });
      closeModal();
      toast(product ? 'Produto atualizado.' : 'Produto adicionado à loja.');
      await renderShell();
      state.tab = 'produtos';
      renderTab();
    });
  }

  /* ---------------- encomendas ---------------- */
  function renderOrders(main) {
    const filters = [['todas', 'Todas']].concat(S.STATUSES.map(status => [status, S.STATUS_LABELS[status]]));
    const query = state.orderQuery.toLowerCase();
    const orders = S.orders.list().filter(order => {
      const matchStatus = state.orderStatus === 'todas' || order.status === state.orderStatus;
      const haystack = (order.ref + ' ' + order.customer.name + ' ' + order.customer.email + ' ' + order.customer.city).toLowerCase();
      return matchStatus && (!query || haystack.includes(query));
    });
    const total = orders.filter(order => order.status !== 'cancelada').reduce((sum, order) => sum + order.total, 0);

    main.innerHTML = safe('' +
      '<div class="panel-card"><div class="panel-card-head">' +
        '<div><h2>Encomendas</h2><p>' + orders.length + ' em vista · ' + money(total) + ' de receita</p></div>' +
        '<span class="inline-search">' + icon('search') + '<input type="search" id="order-search" placeholder="Nº, cliente, cidade" value="' + esc(state.orderQuery) + '"></span>' +
      '</div>' +
      '<div class="chip-row" style="margin-bottom:18px">' + filters.map(([value, label]) =>
        '<button class="chip' + (state.orderStatus === value ? ' is-active' : '') + '" type="button" data-status-filter="' + esc(value) + '">' + esc(label) + '</button>'
      ).join('') + '</div>' +
      (orders.length ? '<div class="table-scroll"><table class="data-table"><thead><tr>' +
        '<th>Encomenda</th><th>Data</th><th>Cliente</th><th>Artigos</th><th>Total</th><th>Pagamento</th><th>Estado</th><th></th>' +
        '</tr></thead><tbody>' + orders.map(order =>
          '<tr>' +
            '<td><strong style="font-weight:500">' + esc(order.ref) + '</strong></td>' +
            '<td class="cell-muted">' + S.fmtDate(order.date) + '</td>' +
            '<td><span>' + esc(order.customer.name) + '</span><br><span class="cell-muted">' + esc(order.customer.city) + '</span></td>' +
            '<td class="cell-muted">' + order.items.reduce((sum, item) => sum + item.qty, 0) + '</td>' +
            '<td class="cell-money">' + money(order.total) + '</td>' +
            '<td><span class="status-pill status-' + esc(order.payment) + '">' + esc(S.PAYMENT_LABELS[order.payment] || order.payment) + '</span></td>' +
            '<td><select class="select-clean" data-order-status="' + esc(order.ref) + '" aria-label="Estado da encomenda" style="font-size:10.5px;padding:6px 24px 6px 9px">' +
              S.STATUSES.map(status => '<option value="' + status + '"' + (order.status === status ? ' selected' : '') + '>' + esc(S.STATUS_LABELS[status]) + '</option>').join('') +
            '</select></td>' +
            '<td class="cell-actions"><button class="mini-btn" type="button" data-order-view="' + esc(order.ref) + '" aria-label="Ver detalhe">' + icon('arrow') + '</button></td>' +
          '</tr>'
        ).join('') + '</tbody></table></div>'
        : '<p class="cell-muted" style="padding-block:16px">Sem encomendas com estes filtros.</p>') +
      '</div>');

    const search = $('#order-search');
    if (search) {
      search.addEventListener('input', () => {
        state.orderQuery = search.value;
        const caret = search.selectionStart;
        renderTab();
        const next = $('#order-search');
        if (next) { next.focus(); next.setSelectionRange(caret, caret); }
      });
    }
    $$('[data-status-filter]', main).forEach(button => button.addEventListener('click', () => {
      state.orderStatus = button.getAttribute('data-status-filter');
      renderTab();
    }));
    $$('[data-order-status]', main).forEach(select => select.addEventListener('change', async () => {
      S.orders.update(select.getAttribute('data-order-status'), { status: select.value });
      toast('Encomenda ' + select.getAttribute('data-order-status') + ' → ' + S.STATUS_LABELS[select.value] + '.');
      await renderShell();
      renderTab();
    }));
    $$('[data-order-view]', main).forEach(button => button.addEventListener('click', () => openOrder(button.getAttribute('data-order-view'))));
  }

  function openOrder(ref) {
    const order = S.orders.get(ref);
    if (!order) return;
    const units = order.items.reduce((sum, item) => sum + item.qty, 0);
    const profit = order.items.reduce((sum, item) => sum + (item.price - (item.cost || 0)) * item.qty, 0);
    modal('' +
      '<h2>' + esc(order.ref) + '</h2>' +
      '<p>' + S.fmtDate(order.date) + ' · ' + units + ' artigo(s) · ' + esc(order.paymentMethod || 'MB Way') + '</p>' +
      '<div class="receipt-items">' + order.items.map(item =>
        '<div class="receipt-item"><div>' + esc(item.name) + ' <small>× ' + item.qty + '</small></div><span>' + money(item.price * item.qty) + '</span></div>'
      ).join('') + '</div>' +
      '<div style="margin-top:14px">' +
        '<div class="summary-row"><span>Subtotal</span><span>' + money(order.subtotal) + '</span></div>' +
        '<div class="summary-row"><span>Portes</span><span>' + (order.shipping === 0 ? 'Grátis' : money(order.shipping)) + '</span></div>' +
        '<div class="summary-row is-total"><span>Total</span><strong>' + money(order.total) + '</strong></div>' +
      '</div>' +
      '<p class="modal-sub">Cliente</p>' +
      '<div class="receipt-grid">' +
        '<div><h3>Nome</h3><p>' + esc(order.customer.name) + '<br>' + esc(order.customer.email) + '<br>' + esc(order.customer.phone) + '</p></div>' +
        '<div><h3>Envio</h3><p>' + esc(order.customer.address) + '<br>' + esc(order.customer.postal) + ' ' + esc(order.customer.city) + '</p></div>' +
      '</div>' +
      (order.notes ? '<p class="modal-sub">Nota do cliente</p><p style="font-size:11.5px;color:#5f6852">“' + esc(order.notes) + '”</p>' : '') +
      '<p class="modal-sub">Gestão</p>' +
      '<div class="form-grid">' +
        '<div class="field"><label for="of-status">Estado</label><select id="of-status">' +
          S.STATUSES.map(status => '<option value="' + status + '"' + (order.status === status ? ' selected' : '') + '>' + esc(S.STATUS_LABELS[status]) + '</option>').join('') +
        '</select></div>' +
        '<div class="field"><label for="of-payment">Pagamento</label><select id="of-payment">' +
          ['pendente', 'pago', 'reembolsado'].map(value => '<option value="' + value + '"' + (order.payment === value ? ' selected' : '') + '>' + S.PAYMENT_LABELS[value] + '</option>').join('') +
        '</select></div>' +
      '</div>' +
      '<p class="cell-muted" style="margin-top:12px">Margem estimada desta encomenda: <strong>' + money(profit) + '</strong> (antes de gastos fixos).</p>' +
      '<div class="form-actions" style="justify-content:space-between">' +
        '<button class="button button-primary" type="button" id="order-save">Guardar</button>' +
        '<button class="button button-outline" type="button" id="order-delete" style="color:#8a3f2b;border-color:#dcb9aa">Eliminar encomenda</button>' +
      '</div>');

    $('#order-save').addEventListener('click', async () => {
      S.orders.update(order.ref, { status: $('#of-status').value, payment: $('#of-payment').value });
      closeModal();
      toast('Encomenda atualizada.');
      await renderShell();
      renderTab();
    });
    $('#order-delete').addEventListener('click', async () => {
      if (!window.confirm('Eliminar a encomenda ' + order.ref + '?')) return;
      S.orders.remove(order.ref);
      closeModal();
      toast('Encomenda eliminada.');
      await renderShell();
      renderTab();
    });
  }

  /* ---------------- gastos ---------------- */
  function renderExpenses(main) {
    const expenses = S.expenses.list();
    const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
    const byCategory = {};
    expenses.forEach(expense => { byCategory[expense.category] = (byCategory[expense.category] || 0) + expense.amount; });
    const categories = Object.keys(byCategory).sort((a, b) => byCategory[b] - byCategory[a]);

    main.innerHTML = safe('' +
      '<div class="panel-card"><div class="panel-card-head">' +
        '<div><h2>Registar um gasto</h2><p>Compras, embalagens, portes, feiras… tudo o que sai da caixa.</p></div>' +
      '</div>' +
      '<form id="expense-form"><div class="manage-form">' +
        '<div class="field"><label for="ef-date">Data</label><input id="ef-date" name="date" type="date" value="' + S.todayISO() + '" required></div>' +
        '<div class="field"><label for="ef-amount">Valor (€)</label><input id="ef-amount" name="amount" type="number" min="0.01" step="0.01" placeholder="0,00" required></div>' +
        '<div class="field"><label for="ef-category">Categoria</label><select id="ef-category" name="category">' +
          S.EXPENSE_CATEGORIES.map(category => '<option value="' + esc(category) + '">' + esc(category) + '</option>').join('') +
        '</select></div>' +
        '<div class="field is-wide"><label for="ef-desc">Descrição</label><input id="ef-desc" name="description" placeholder="Ex.: Reposição de algodão — fornecedor" required></div>' +
        '<div class="form-actions"><button class="button button-primary" type="submit">' + icon('plus') + 'Registar gasto</button>' +
          '<span class="cell-muted">Total atual: <strong>' + money(total) + '</strong></span></div>' +
      '</div></form></div>' +

      '<div class="kpi-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">' +
        '<div class="kpi"><span class="kpi-label">Gastos totais</span><span class="kpi-value">' + money(total) + '</span><span class="kpi-note">' + expenses.length + ' registos</span></div>' +
        '<div class="kpi"><span class="kpi-label">Categoria com mais peso</span><span class="kpi-value" style="font-size:22px">' + esc(categories[0] || '—') + '</span><span class="kpi-note">' + (categories[0] ? money(byCategory[categories[0]]) : 'Sem gastos registados') + '</span></div>' +
      '</div>' +

      '<div class="panel-card"><div class="panel-card-head"><div><h2>Histórico de gastos</h2><p>Do mais recente para o mais antigo.</p></div></div>' +
      (expenses.length ? '<div class="table-scroll"><table class="data-table"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Valor</th><th></th></tr></thead><tbody>' +
        expenses.map(expense =>
          '<tr>' +
            '<td class="cell-muted">' + S.fmtDate(expense.date) + '</td>' +
            '<td>' + esc(expense.description) + '</td>' +
            '<td><span class="tag-mini">' + esc(expense.category) + '</span></td>' +
            '<td class="cell-money">' + money(expense.amount) + '</td>' +
            '<td class="cell-actions"><button class="mini-btn is-danger" type="button" data-expense-delete="' + esc(expense.id) + '" aria-label="Eliminar gasto">' + icon('close') + '</button></td>' +
          '</tr>'
        ).join('') + '</tbody></table></div>'
        : '<p class="cell-muted" style="padding-block:16px">Ainda não há gastos registados.</p>') +
      '</div>');

    const form = $('#expense-form');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(form);
      const amount = parseFloat(data.get('amount'));
      const description = String(data.get('description') || '').trim();
      if (!(amount > 0) || description.length < 2) {
        toast('Indique a descrição e um valor maior do que zero.', 'error');
        return;
      }
      S.expenses.save({ date: data.get('date') || S.todayISO(), description, category: data.get('category'), amount });
      toast('Gasto registado.');
      await renderShell();
      renderTab();
    });

    $$('[data-expense-delete]', main).forEach(button => button.addEventListener('click', async () => {
      if (!window.confirm('Eliminar este gasto?')) return;
      S.expenses.remove(button.getAttribute('data-expense-delete'));
      toast('Gasto eliminado.');
      await renderShell();
      renderTab();
    }));
  }

  /* ---------------- definições ---------------- */
  async function renderSettings(main) {
    const settings = S.settings();
    const user = (await S.auth.current()) || {};
    main.innerHTML = safe('' +
      '<div class="panel-grid-2">' +
        '<div class="panel-card"><div class="panel-card-head"><div><h2>Dados da loja</h2><p>Aparecem na loja e nas encomendas.</p></div></div>' +
          '<form id="settings-form"><div class="form-grid">' +
            '<div class="field is-wide"><label for="sf-name">Nome da loja</label><input id="sf-name" name="storeName" value="' + esc(settings.storeName) + '"></div>' +
            '<div class="field is-wide"><label for="sf-email">Email da loja</label><input id="sf-email" name="ownerEmail" type="email" value="' + esc(settings.ownerEmail) + '"></div>' +
            '<div class="field"><label for="sf-shipping">Portes de envio (€)</label><input id="sf-shipping" name="shipping" type="number" min="0" step="0.05" value="' + Number(settings.shipping || 0) + '"></div>' +
            '<div class="field"><label for="sf-free">Portes grátis a partir de (€)</label><input id="sf-free" name="freeShippingFrom" type="number" min="0" step="0.5" value="' + Number(settings.freeShippingFrom || 0) + '"></div>' +
          '</div>' +
          '<div class="form-actions"><button class="button button-primary" type="submit">Guardar</button></div>' +
          '<p class="form-message is-ok" id="settings-message" hidden></p></form>' +
        '</div>' +

        '<div class="panel-card"><div class="panel-card-head"><div><h2>Segurança</h2><p>' + esc(user.email || '') + '</p></div></div>' +
          '<form id="password-form"><div class="form-grid">' +
            '<div class="field is-wide"><label for="pw-current">Palavra-passe atual</label><input id="pw-current" name="current" type="password" autocomplete="current-password" required></div>' +
            '<div class="field"><label for="pw-new">Nova palavra-passe</label><input id="pw-new" name="next" type="password" autocomplete="new-password" required></div>' +
            '<div class="field"><label for="pw-repeat">Repetir nova</label><input id="pw-repeat" name="repeat" type="password" autocomplete="new-password" required></div>' +
          '</div>' +
          '<div class="form-actions"><button class="button button-primary" type="submit">Alterar palavra-passe</button></div>' +
          '<p class="form-message" id="password-message" hidden></p>' +
          '<p class="cell-muted" style="margin-top:14px">A conta da dona é <strong>' + esc(user.email || '') + '</strong>. A palavra-passe é guardada com PBKDF2-SHA-256 e salt. Nunca a partilhe.</p></form>' +
        '</div>' +
      '</div>' +

      '<div class="panel-card"><div class="panel-card-head"><div><h2>Cópia de segurança</h2><p>Todos os dados vivem neste navegador. Exporte de vez em quando.</p></div></div>' +
        '<div class="form-actions" style="margin-top:0">' +
          '<button class="button button-primary" type="button" id="export-data">Descarregar cópia (.json)</button>' +
          '<label class="button button-outline" style="cursor:pointer">Importar cópia<input type="file" id="import-data" accept="application/json" hidden></label>' +
          '<button class="button button-outline" type="button" id="reset-data" style="color:#8a3f2b;border-color:#dcb9aa">Repor dados de demonstração</button>' +
        '</div>' +
        '<div class="notice notice-info" style="margin-top:16px">' + icon('heart') + '<span>Este site guarda tudo no próprio navegador (localStorage). Funciona sem internet, mas cada computador tem os seus dados — para uma loja verdadeira, com vários dispositivos, é preciso um servidor.</span></div>' +
      '</div>' +

      '<div class="panel-card"><div class="panel-card-head"><div><h2>Como funciona o painel</h2><p>Um guia de bolso.</p></div></div>' +
        '<div class="receipt-grid">' +
          '<div><h3>Adicionar produto</h3><p>Produtos → Novo produto. Preencha nome, preço e stock. O artigo aparece logo na loja pública.</p></div>' +
          '<div><h3>Ver encomendas</h3><p>Encomendas → escolha o estado (nova, em preparação, enviada, concluída). O cliente vê a atualização na conta dele.</p></div>' +
          '<div><h3>Registar gastos</h3><p>Gastos → indique data, valor e categoria. Tudo entra automaticamente no lucro líquido.</p></div>' +
          '<div><h3>Ler os lucros</h3><p>Receita − custo dos produtos = lucro bruto. Lucro bruto − gastos = lucro líquido.</p></div>' +
        '</div>' +
      '</div>');

    $('#settings-form').addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(event.target);
      S.saveSettings({
        storeName: String(data.get('storeName') || '').trim() || 'Kikau’s Retrosaria',
        ownerEmail: String(data.get('ownerEmail') || '').trim(),
        shipping: parseFloat(data.get('shipping')) || 0,
        freeShippingFrom: parseFloat(data.get('freeShippingFrom')) || 0
      });
      const message = $('#settings-message');
      message.textContent = 'Dados da loja guardados.';
      message.hidden = false;
      toast('Definições guardadas.');
      await renderShell();
      renderTab();
    });

    $('#password-form').addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(event.target);
      const message = $('#password-message');
      if (data.get('next') !== data.get('repeat')) {
        message.textContent = 'A nova palavra-passe não coincide.';
        message.className = 'form-message is-error';
        message.hidden = false;
        return;
      }
      const result = await S.auth.changePassword(data.get('current'), data.get('next'));
      message.className = 'form-message ' + (result.ok ? 'is-ok' : 'is-error');
      message.textContent = result.ok ? 'Palavra-passe alterada com sucesso.' : result.error;
      message.hidden = false;
      if (result.ok) event.target.reset();
    });

    $('#export-data').addEventListener('click', () => {
      const blob = new Blob([S.exportData()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'kikaus-loja-' + S.todayISO() + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast('Cópia de segurança descarregada.');
    });

    $('#import-data').addEventListener('change', event => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        const result = await S.importData(String(reader.result));
        if (!result.ok) { toast(result.error, 'error'); return; }
        toast('Cópia importada.');
        await renderShell();
        renderTab();
      };
      reader.readAsText(file);
    });

    $('#reset-data').addEventListener('click', async () => {
      if (!window.confirm('Repor os dados de demonstração? Todas as alterações feitas neste navegador serão perdidas.')) return;
      await S.resetDemo();
      toast('Dados de demonstração repostos. A palavra-passe da dona volta a estar em primeiro acesso.');
      await renderShell();
      renderTab();
    });
  }

  /* ---------------- arranque ---------------- */
  S.ready().then(bootPanel).catch(error => console.error(error));
})();
