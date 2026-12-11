'use strict';
/* Harness de pentest: carrega o site real ("Site v3") dentro do jsdom,
   com localStorage limpo ou pré-populado, e devolve as janelas/jsdom. */
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const SITE = path.resolve(__dirname, '..', '..', 'Site v3');

function quietConsole() {
  const vc = new VirtualConsole();
  vc.on('jsdomError', () => {});
  vc.on('error', () => {});
  vc.on('warn', () => {});
  return vc;
}

function makeJSDOM(htmlFile, opts) {
  const options = opts || {};
  const vc = quietConsole();
  const dom = new JSDOM('<!DOCTYPE html><html></html>', {
    url: options.url || 'http://localhost/'.concat(htmlFile),
    runScripts: 'outside-only',
    virtualConsole: vc,
  });
  return { dom, vc };
}

/* Carrega uma página real do site, injetando opcionalmente chaves de localStorage. */
async function loadPage(htmlFile, localStorageSeed, query, options) {
  const opts = options || {};
  const fs = require('fs');
  let html = fs.readFileSync(path.join(SITE, htmlFile), 'utf8');
  // remove todos os <script src=...> — serão executados manualmente com runScripts outside-only
  const scripts = [];
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (m, attrs, inline) => {
    const srcMatch = /src\s*=\s*"([^"]+)"/i.exec(attrs);
    if (srcMatch) scripts.push({ src: srcMatch[1] });
    else if (inline.trim()) scripts.push({ inline: inline });
    return '';
  });
  // quando o script original tinha defer, a ordem já é a dos <script> no HTML; mantemos essa ordem.
  const url = 'http://localhost/' + htmlFile + (query ? '?' + query : '');
  const vc = quietConsole();
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', virtualConsole: vc, pretendToBeVisual: true });
  const win = dom.window;
  // jsdom não expõe Web Crypto nem btoa/atob em todos os contextos: polyfill de teste.
  const nodeCrypto = require('crypto').webcrypto;
  if (opts.insecureCrypto) {
    // simula file:// sem Web Crypto: crypto existe (getRandomValues) mas sem subtle
    Object.defineProperty(win, 'crypto', { value: { getRandomValues: nodeCrypto.getRandomValues.bind(nodeCrypto) }, configurable: true });
  } else if (!win.crypto || !win.crypto.subtle) {
    Object.defineProperty(win, 'crypto', { value: nodeCrypto, configurable: true });
  }
  if (typeof win.btoa !== 'function') {
    win.btoa = value => Buffer.from(String(value), 'binary').toString('base64');
    win.atob = value => Buffer.from(String(value), 'base64').toString('binary');
  }
  if (typeof win.TextEncoder !== 'function') {
    win.TextEncoder = require('util').TextEncoder;
    win.TextDecoder = require('util').TextDecoder;
  }
  if (localStorageSeed) {
    Object.keys(localStorageSeed).forEach(k => win.localStorage.setItem(k, localStorageSeed[k]));
  }
  for (const s of scripts) {
    if (s.src) {
      const code = fs.readFileSync(path.join(SITE, s.src), 'utf8');
      win.eval(code);
    } else {
      win.eval(s.inline);
    }
  }
  return { dom, win, doc: win.document };
}

module.exports = { SITE, loadPage };
