'use strict';

// Navegação móvel: as ligações são páginas HTML normais e funcionam sem JavaScript.
const menuToggle = document.querySelector('.nav-toggle');
const mainNav = document.getElementById('main-nav');

function closeMenu() {
  if (!menuToggle || !mainNav) return;
  mainNav.classList.remove('is-open');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', 'Abrir menu');
}

if (menuToggle && mainNav) {
  menuToggle.addEventListener('click', () => {
    const isOpen = menuToggle.getAttribute('aria-expanded') !== 'true';
    mainNav.classList.toggle('is-open', isOpen);
    menuToggle.setAttribute('aria-expanded', String(isOpen));
    menuToggle.setAttribute('aria-label', isOpen ? 'Fechar menu' : 'Abrir menu');
  });
  mainNav.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mainNav.classList.contains('is-open')) {
      closeMenu();
      menuToggle.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('.site-header')) closeMenu();
  });
  const wideScreen = window.matchMedia('(min-width: 761px)');
  if (wideScreen.addEventListener) {
    wideScreen.addEventListener('change', event => { if (event.matches) closeMenu(); });
  } else if (wideScreen.addListener) {
    wideScreen.addListener(event => { if (event.matches) closeMenu(); });
  }
}

const header = document.getElementById('site-header');
function updateHeader() {
  if (header) header.classList.toggle('scrolled', window.scrollY > 12);
}
window.addEventListener('scroll', updateHeader, { passive: true });
updateHeader();

const copyrightYear = document.getElementById('copyright-year');
if (copyrightYear) copyrightYear.textContent = new Date().getFullYear();

// Pesquisa local: não envia consultas nem utiliza serviços externos.
const searchInput = document.getElementById('catalog-search');
if (searchInput) {
  const results = [...document.querySelectorAll('#search-results .search-result')];
  const label = document.getElementById('search-results-label');
  const empty = document.getElementById('search-empty');
  const normalise = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  function filterCollections() {
    const words = normalise(searchInput.value).split(/\s+/).filter(Boolean);
    let count = 0;
    results.forEach(result => {
      const text = normalise(`${result.textContent} ${result.dataset.keywords || ''}`);
      const matches = words.every(word => text.includes(word));
      result.hidden = !matches;
      if (matches) count += 1;
    });
    label.textContent = words.length
      ? `${count} ${count === 1 ? 'COLEÇÃO ENCONTRADA' : 'COLEÇÕES ENCONTRADAS'}`
      : 'EXPLORE AS NOSSAS COLEÇÕES';
    empty.hidden = count !== 0;
  }

  searchInput.addEventListener('input', filterCollections);
  searchInput.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    const visible = results.filter(result => !result.hidden);
    if (visible.length === 1) {
      event.preventDefault();
      window.location.href = visible[0].href;
    }
  });
  filterCollections();
}

// O formulário apenas prepara texto no dispositivo; não envia nem guarda dados.
const contactForm = document.getElementById('contact-form');
if (contactForm) {
  const formView = document.getElementById('contact-form-view');
  const readyView = document.getElementById('contact-ready-view');
  const nameInput = document.getElementById('contact-name');
  const collectionInput = document.getElementById('contact-collection');
  const messageInput = document.getElementById('contact-message');
  const prepareButton = document.getElementById('prepare-message');
  const preparedMessage = document.getElementById('prepared-message');
  const copyButton = document.getElementById('copy-message');
  const copyStatus = document.getElementById('copy-status');
  const backButton = document.querySelector('.back-to-form');
  const collectionNames = {
    linhas: 'Linhas & fios',
    rendas: 'Fitas & rendas',
    botoes: 'Botões com história',
    essenciais: 'Pequenos essenciais'
  };

  const subject = new URLSearchParams(window.location.search).get('assunto');
  if (subject && Object.prototype.hasOwnProperty.call(collectionNames, subject)) {
    const collectionName = collectionNames[subject];
    collectionInput.value = collectionName;
    messageInput.value = `Gostaria de saber mais sobre a coleção ${collectionName.toLowerCase()}. `;
  }

  document.getElementById('contact-fields').disabled = false;
  prepareButton.disabled = false;
  [nameInput, messageInput].forEach(input => input.addEventListener('input', () => input.setCustomValidity('')));

  function prepareMessage() {
    const name = nameInput.value.trim();
    const message = messageInput.value.trim();
    nameInput.setCustomValidity(name.length >= 2 ? '' : 'Escreva o seu nome com pelo menos duas letras.');
    messageInput.setCustomValidity(message.length >= 8 ? '' : 'Conte-nos a sua ideia com pelo menos oito caracteres.');
    if (!contactForm.reportValidity()) return;

    preparedMessage.value = `Olá, Kikaus! O meu nome é ${name}.\n\nAssunto: ${collectionInput.value}\n\n${message}\n\nAté já!`;
    copyStatus.textContent = '';
    formView.hidden = true;
    readyView.hidden = false;
    document.getElementById('contact-ready-title').focus();
  }

  prepareButton.addEventListener('click', prepareMessage);
  contactForm.addEventListener('submit', event => {
    event.preventDefault();
    prepareMessage();
  });

  copyButton.addEventListener('click', async () => {
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(preparedMessage.value);
        copied = true;
      }
    } catch (_) { /* A seleção manual continua disponível. */ }

    if (!copied) {
      preparedMessage.focus();
      preparedMessage.select();
      try { copied = document.execCommand('copy'); } catch (_) { copied = false; }
    }
    if (copied) {
      copyButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#icon-check"/></svg> Mensagem copiada';
      copyStatus.textContent = 'Agora é só abrir o Instagram e colar a sua mensagem.';
    } else {
      preparedMessage.focus();
      preparedMessage.select();
      copyStatus.textContent = 'O texto está selecionado. Copie-o e cole-o na conversa do Instagram.';
    }
  });

  backButton.addEventListener('click', () => {
    readyView.hidden = true;
    formView.hidden = false;
    copyStatus.textContent = '';
    copyButton.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#icon-copy"/></svg> 1. Copiar mensagem';
    messageInput.focus();
  });
}

// Conserva o comportamento nativo de teclado e mantém só uma resposta aberta.
const faqItems = [...document.querySelectorAll('.light-faq details')];
faqItems.forEach(item => {
  item.addEventListener('toggle', () => {
    if (item.open) faqItems.forEach(other => { if (other !== item) other.open = false; });
  });
});

// Alternância entre modo claro e escuro (guardada no navegador).
const themeButtons = document.querySelectorAll('[data-theme-toggle]');

function currentTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme, persist) {
  const isDark = theme === 'dark';
  if (isDark) document.documentElement.dataset.theme = 'dark';
  else document.documentElement.removeAttribute('data-theme');

  document.querySelectorAll('[data-theme-toggle]').forEach(button => {
    button.setAttribute('aria-pressed', String(isDark));
    button.setAttribute('aria-label', isDark ? 'Mudar para modo claro' : 'Mudar para modo escuro');
    button.setAttribute('title', isDark ? 'Modo claro' : 'Modo escuro');
    const label = button.querySelector('.theme-toggle-label');
    if (label) label.textContent = isDark ? 'Modo claro' : 'Modo escuro';
  });

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark ? '#191e17' : '#f8f6ee');

  if (persist) {
    try { localStorage.setItem('kikaus.tema', isDark ? 'escuro' : 'claro'); } catch (error) { /* ignora */ }
  }
}

if (themeButtons.length) {
  themeButtons.forEach(button => {
    button.addEventListener('click', () => applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true));
  });
  applyTheme(currentTheme(), false);
}
