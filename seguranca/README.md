# Segurança — Retrosaria

Duas coisas vivem aqui:

1. **`attacks/`** — o teste de intrusão original, contra o site **antes** das correções (`Site v3` no commit `78c9079`). Provas em `evidence/`.
2. **`regression/`** — a verificação do site **corrigido**: os ataques já não passam e os fluxos continuam a funcionar.

```bash
npm install

npm test              # reproduz os ataques originais (21 descobertas)
npm run regression    # 22 verificações funcionais + 9/9 ataques neutralizados
```

| Ficheiro | Papel |
|---|---|
| `attacks/01-session-forgery.js` | Forja de sessão / escalada de role |
| `attacks/02-password-hash.js` | Hash fraco, dicionário, segunda pré-imagem |
| `attacks/02b-hash-gpu-estimate.js` | Força bruta nativa (C, 8 threads) |
| `attacks/03-account-takeover.js` | Tomada de conta por email não verificado |
| `attacks/04-idor-orders.js` | IDOR e enumeração de encomendas |
| `attacks/05-html-injection.js` | Injeção de markup via backup |
| `attacks/06-backup-dos.js` | Import sem schema → painel em branco |
| `regression/after-fixes.js` | 22 verificações do site corrigido |
| `regression/retest-attacks.js` | Re-teste dos achados F1–F6 |

- `tools/harness.js` — carrega páginas reais num jsdom (com polyfill de Web Crypto para teste).
- `tools/crack-hash.js` — djb2 em JS; `tools/djb2-gpu.c` — brute-forcer em C (~21M hashes/s).
- `RELATORIO-PENTEST.md` — relatório do teste.
- `RELATORIO-REMEDIACAO.md` — o que foi corrigido, o que só um servidor resolve, e como verificar.
