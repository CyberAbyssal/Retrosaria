# Laboratório de testes de intrusão — Retrosaria

Ataques automatizados contra o site real em `../Site v3`, executados num
harness `jsdom` (o site real, com `localStorage` real). Nada aqui deve ser
publicado no site em produção.

```bash
npm install                 # jsdom (única dependência)
node attacks/run-all.js     # todos os ataques + resumo
node attacks/04-idor-orders.js   # um ataque individual
```

| Ficheiro | Ataque |
|---|---|
| `attacks/01-session-forgery.js` | Forja de sessão / escalada de role / dump da BD |
| `attacks/02-password-hash.js` | Análise do hash, dicionário, pré-imagens |
| `attacks/02b-hash-gpu-estimate.js` | Força bruta nativa (C, 8 threads) + projeção |
| `attacks/03-account-takeover.js` | Tomada de conta por email não verificado |
| `attacks/04-idor-orders.js` | IDOR e enumeração de encomendas (PII) |
| `attacks/05-html-injection.js` | Injeção de markup via backup manipulado |
| `attacks/06-backup-dos.js` | Import sem schema → painel em branco |

- `tools/harness.js` — carrega páginas reais com `localStorage` opcionalmente semeado.
- `tools/crack-hash.js` — djb2-xor em JS (dicionário/força bruta).
- `tools/djb2-gpu.c` — brute-forcer em C (~21M hashes/s na VM de teste).
- `evidence/` — resultados JSON de cada ataque. `../RELATORIO-PENTEST.md` — relatório final.
