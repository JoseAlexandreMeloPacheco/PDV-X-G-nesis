const fs = require('fs');
const code = fs.readFileSync('src/persistencia/persistencia.js', 'utf8');
let level = 0;
const lines = code.split('\n');

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  for (const char of line) {
    if (char === '{') level++;
    if (char === '}') level--;
  }
  
  if (level < 0) {
    console.log(`ERRO: Linha ${i + 1} fecha chave sem abrir`);
    console.log(`Nível: ${level}`);
    console.log(`Linha: ${line.trim()}`);
    break;
  }
}

console.log('\nNível final de aninhamento:', level);
if (level > 0) {
  console.log(`ERRO: Faltam ${level} chaves de fechamento`);
} else if (level === 0) {
  console.log('OK: Chaves balanceadas');
}
