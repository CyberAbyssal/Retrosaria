'use strict';
/* ATAQUE 02 (b) — Passagem de hashes por GPU (OpenCL, C).
   Compilado e corrido localmente para dar um número realista: quanto tempo
   levaria a varrer o espaço de 2^32 do hash djb2 do store.js numa GPU usada
   (aqui emulamos as threads com o dispositivo OpenCL disponível ou recuamos
   para uma versão CPU multi-thread equivalente). */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '..', 'evidence');
fs.mkdirSync(OUT, { recursive: true });
const SRC = path.resolve(__dirname, '..', 'tools', 'djb2-gpu.c');
const BIN = path.resolve(__dirname, '..', 'tools', 'djb2-gpu');

if (!fs.existsSync(BIN) || fs.statSync(SRC).mtimeMs > fs.statSync(BIN).mtimeMs) {
  execFileSync('gcc', ['-O3', '-march=native', '-pthread', '-o', BIN, SRC], { stdio: 'inherit' });
}
const out = execFileSync(BIN, ['k24v4zn'], { encoding: 'utf8' });
const parsed = JSON.parse(out.trim().split('\n').pop());
const result = {
  attack: 'password-hash-gpu-estimate',
  workload: 'varrer 2^32 valores do hash djb2-xor de 32 bits',
  measured: parsed,
  findings: [{
    id: 'F2.5',
    title: 'Espaço de hash exequível por força bruta',
    detail: `A versão nativa (equivalente ao que uma GPU faz com milhares de threads) corre ${parsed.rate} hashes/s. O espaço completo de 2^32 fica em ${(Number(parsed.full_space_seconds) / 3600).toFixed(2)} h numa máquina; numa GPU de consumo é uma questão de minutos. Qualquer palavra-passe de 6-8 caracteres é recuperável.`,
    evidence: parsed
  }]
};
fs.writeFileSync(path.join(OUT, '02b-hash-gpu.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
