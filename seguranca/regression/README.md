# Regressão pós-correção

Correm contra o site **corrigido** em `../../Site v3` e verificam que os
ataques do relatório já não funcionam e que os fluxos continuam a operar.

```bash
cd seguranca
node regression/after-fixes.js     # 22 verificações funcionais
node regression/retest-attacks.js  # re-teste dos achados F1–F6
```
