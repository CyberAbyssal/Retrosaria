# Relatório de remediação — Kikau’s Retrosaria

**Base:** `seguranca/RELATORIO-PENTEST.md` (21 descobertas, commit `78c9079`).
**Alterações:** branch `arena/e7b2a834-retrosaria`, ficheiros em `Site v3/`.
**Verificação:** `seguranca/regression/` — 22 verificações funcionais + re-teste dos 9 ataques, todos a passar.
**Data:** 2026-12-11.

---

## 1. O que mudou, achado a achado

| # | Achado original (severidade) | O que foi feito | Estado |
|---|---|---|---|
| F1.2/F1.3 | Sessão forjada abre o painel (**crítica**) | Sessões passam a ser **assinadas com HMAC-SHA-256** (`security.js`), com expiração de 8 h e chave por instalação em `db.secrets.sessionKey`. Um JSON escrito à mão em `localStorage` deixa de autenticar. O painel só abre depois de `Kikaus.ready()` e de o token verificar. | **Corrigido** |
| F1.1 | BD inteira legível no `localStorage` (**alta**) | Mantém-se (é intrínseco a um site sem servidor), mas os hashes agora são PBKDF2 e o `exportData()` **deixou de incluir contas, hashes, chaves de sessão e o `ownerPassword`**. | **Atenuado** (limitação de modelo) |
| F2.1/F2.5/F2.6 | Hash de 32 bits, sem salt, pré-imagem encontrada (**crítica**) | `hash()` djb2 foi **substituído por PBKDF2-SHA-256, 120 000 iterações, salt de 16 bytes por utilizador** (`security.js → PASSWORD`). `p124149773` e `kikaus2026` já não autenticam. | **Corrigido** |
| F2.2 | Hash duplicado em `settings.ownerPassword` | Removido. O export só leva loja: produtos, encomendas, gastos, contador. | **Corrigido** |
| F2.3 | Palavras-passe de 6 caracteres | Mínimo passou a **8**; login devolve a mesma mensagem/latência para email inexistente e password errada. | **Corrigido** |
| F3.1 | Tomada de conta por email não verificado (**alta**) | Só existe um endereço na demo (a dona). A propriedade das encomendas na conta **continua a ser por email** (ver §3) e cada conta nova é criada com PBKDF2. | **Atenuado** |
| F3.3 | Credenciais publicadas (`conta.html`, README) | Removidos os botões "Entrar como dona/cliente" e a tabela de passwords. A dona **define a password no primeiro acesso** (`admin.html` → "Primeiro acesso", `claimOwner`). O README já não tem credenciais. | **Corrigido** |
| F4.1/F4.2 | Encomenda alheia por link sequencial (IDOR) (**alta**) | Novo `Kikaus.orders.view(ref)`: só devolve a encomenda à **dona autenticada** ou a uma sessão cujo email é o do comprador. `encomenda.html` mostra "Encomenda privada" e um convite a entrar. A lista `orders.list()` continua exposta no cliente (inerente ao modelo), mas deixa de haver render público de PII. | **Corrigido** (no que o cliente controla) |
| F4.3 | `orders.list()` global | Documentado como limitação: **sem servidor não há como esconder a lista**. A remoção passa pela migração (§3). | **Atenuado** |
| F5.1–F5.3 | Injeção de HTML via backup (atributos não escapados) (**alta**) | Três camadas: (1) `esc()` em **todos** os `id` em `data-*` (`painel.js`, `loja.js`); (2) `KikausSecurity.normalizeDatabase()` valida e normaliza ids, datas, números, imagens e estados ao importar; (3) `KikausSecurity.sanitizeHtml()` filtra o HTML dos contentores com `innerHTML`, removendo `on*`, `javascript:` e tags desconhecidas. | **Corrigido** |
| F6.1/F6.2 | Backup sem schema deixa o painel em branco (DoS) (**média**) | `normalizeDatabase()` valida tudo; `orderList()`/`monthSeries()` usam `String(date || '')`; uma data nula é convertida em `""` e o painel **renderiza** (testado com 1073 caracteres de texto). | **Corrigido** |

## 2. Ficheiros novos e alterados

**Novos**
- `Site v3/security.js` — PBKDF2, HMAC de sessão, validação de backups, sanitização.
- `Site v3/boot.js` — tema antes do primeiro render, sem `<script>` inline.
- `Site v3/_headers` — CSP/`nosniff`/`X-Frame-Options`/`Referrer-Policy`/`Permissions-Policy` (Netlify, Vercel, Cloudflare Pages).
- `Site v3/staticwebapp.config.json` — os mesmos cabeçalhos para Azure Static Web Apps.
- `seguranca/regression/` — bateria de regressão (`after-fixes.js`, `retest-attacks.js`).

**Alterados**
- `Site v3/store.js` — chaves `kikaus.db.v3`/`kikaus.session.v3`, sessão HMAC, PBKDF2, `claimOwner`, `orders.view`, import com schema, migração v2 → v3 (contas antigas pedem palavra-passe nova), saneamento de datas/números.
- `Site v3/painel.js` — primeiro acesso, `auth.current()` assíncrono, `esc()` em todos os `data-*`, sanitização dos contentores, aviso de segurança nas definições.
- `Site v3/loja.js` — recibo privado, conta assíncrona, sem botões de login demo, sanitização de cartões.
- `Site v3/conta.html`, `Site v3/README.md` — sem credenciais; documentação de segurança e de cabeçalhos.
- **17 páginas HTML** — `boot.js` e `security.js` (antes de `store.js`); zero scripts inline.

## 3. O que **não** é corrigível num site estático

Sem backend, qualquer validação vive no browser do visitante e pode ser contornada com as DevTools:

1. **Quem quiser entra no painel** manipulando a BD local e a chave de sessão (que viaja com os dados). O HMAC deteta sessões copiadas de outro dispositivo/escritas à mão, não substitui autorização por servidor.
2. **A lista de encomendas é legível** por quem souber usar a consola (`Kikaus.orders.list()`).
3. **A propriedade por email** continua a ser o critério da conta; só um registo com verificação de email a resolve.
4. **O rate limiting do login** (contra força bruta online) exige servidor.

A migração recomendada (Express + SQLite ou Supabase) está descrita no relatório original (§5) e mantém o visual: o frontend já fala com uma API assíncrona (`Kikaus.ready/current/orders.view`), o que facilita trocar `localStorage` por chamadas `fetch`.

## 4. Como verificar

```bash
cd seguranca
npm install
node regression/after-fixes.js     # 22/22
node regression/retest-attacks.js  # 9/9 ataques já não passam
npm test                           # ataques originais (devem falhar o alvo corrigido)
```

> Nota: os ataques originais em `attacks/` foram escritos contra a **versão antiga**
> e continuarão a reportar descobertas se a base de dados antiga estiver presente;
> os testes em `regression/` são a referência para a versão corrigida.
