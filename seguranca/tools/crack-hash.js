'use strict';
/* Cracking do "hash" do store.js (djb2-xor 32-bit, prefixo fixo "kikaus::").
   32 bits => ~4.3e9 valores possíveis. Com 3M hashes/s, um espaço de 1e8-1e9
   é varrido em segundos/minutos, e o resultado prova que não é criptográfico. */
function hash(text) {
  const salted = 'kikaus::' + String(text);
  let h = 5381;
  for (let i = 0; i < salted.length; i += 1) h = ((h * 33) ^ salted.charCodeAt(i)) >>> 0;
  return 'k' + h.toString(36);
}
module.exports = { hash };

if (require.main === module) {
  const target = process.argv[2];
  const max = parseInt(process.argv[3] || '100000000', 10);
  const t = Date.now();
  for (let i = 0; i < max; i += 1) {
    if (hash('p' + i) === target) {
      console.log(JSON.stringify({ found: 'p' + i, iterations: i + 1, seconds: (Date.now() - t) / 1000 }));
      process.exit(0);
    }
  }
  console.log(JSON.stringify({ found: null, tried: max, seconds: (Date.now() - t) / 1000 }));
}
