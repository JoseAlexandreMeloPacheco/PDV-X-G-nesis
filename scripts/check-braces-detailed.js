const fs = require('fs');
const code = fs.readFileSync('src/persistencia/persistencia.js', 'utf8');
let level = 0;
const lines = code.split('\n');

console.log('Analisando chaves...\n');

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const prevLevel = level;
  
  for (const char of line) {
    if (char === '{') level++;
    if (char === '}') level--;
  }
  
  // Mostrar mudanças significativas
  if (Math.abs(level - prevLevel) > 0) {
    console.log(`Linha ${(i + 1).toString().padStart(4)}: Nível ${prevLevel} -> ${level} | ${line.trim().substring(0, 70)}`);
  }
  
  if (level < 0) {
    console.log(`\n❌ ERRO: Linha ${i + 1} fecha chave sem abrir!`);
    break;
  }
}

console.log(`\n📊 Nível final: ${level}`);
if (level > 0) {
  console.log(`❌ Faltam ${level} chaves de fechamento`);
} else if (level === 0) {
  console.log('✅ Chaves balanceadas');
}
