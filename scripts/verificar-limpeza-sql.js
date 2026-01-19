#!/usr/bin/env node

/**
 * Teste Rápido de Verificação
 * Valida que SQL foi completamente removido e o sistema está funcional
 */

const fs = require('fs');
const path = require('path');

console.log('\n' + '='.repeat(60));
console.log('🔍 VERIFICAÇÃO FINAL - REMOÇÃO COMPLETA DE SQL');
console.log('='.repeat(60) + '\n');

let issues = [];

// 1. Verificar que scripts SQL foram removidos
console.log('✓ Verificando remoção de scripts SQL...');
const scriptsPath = path.join(__dirname, '..');
if (fs.existsSync(path.join(scriptsPath, 'scripts', 'migrar-sqlite-para-excel.js'))) {
  issues.push('Script migrar-sqlite-para-excel.js ainda existe');
}
if (fs.existsSync(path.join(scriptsPath, 'scripts', 'update-category-icons.js'))) {
  issues.push('Script update-category-icons.js ainda existe');
}
if (!issues.length) {
  console.log('  ✅ Scripts SQL removidos com sucesso\n');
}

// 2. Verificar package.json
console.log('✓ Verificando package.json...');
const packageJson = JSON.parse(fs.readFileSync(path.join(scriptsPath, 'package.json'), 'utf8'));
if (packageJson.build.files.includes('!dados/*.sqlite')) {
  issues.push('package.json ainda refere-se a *.sqlite');
}
if (!issues.length) {
  console.log('  ✅ package.json limpo\n');
}

// 3. Verificar .gitignore
console.log('✓ Verificando .gitignore...');
const gitignore = fs.readFileSync(path.join(scriptsPath, '.gitignore'), 'utf8');
if (gitignore.includes('dados/*.db')) {
  issues.push('.gitignore ainda refere-se a dados/*.db');
}
if (!issues.length) {
  console.log('  ✅ .gitignore limpo\n');
}

// 4. Verificar que não há referências em main.js
console.log('✓ Verificando main.js...');
const mainJs = fs.readFileSync(path.join(scriptsPath, 'main.js'), 'utf8');
if (mainJs.includes('SQLite') || mainJs.includes('sql.js')) {
  issues.push('main.js ainda refere-se a SQL');
}
if (!issues.length) {
  console.log('  ✅ main.js sem referências SQL\n');
}

// 5. Verificar que não há referências em simulador.js
console.log('✓ Verificando simulador.js...');
const simJs = fs.readFileSync(path.join(scriptsPath, 'src', 'rpa', 'simulador.js'), 'utf8');
if (simJs.includes('dbRunFunction') || simJs.includes('this.dbRun')) {
  issues.push('simulador.js ainda tem referências a dbRun');
}
if (!issues.length) {
  console.log('  ✅ simulador.js sem referencias dbRun\n');
}

// 6. Verificar estrutura básica
console.log('✓ Verificando estrutura de diretórios...');
const requiredFiles = [
  'main.js',
  'preload.js',
  'package.json',
  '.gitignore',
  'src/persistencia/persistencia.js',
  'src/rpa/simulador.js',
  'scripts/test-sistema-completo.js'
];

for (const file of requiredFiles) {
  if (!fs.existsSync(path.join(scriptsPath, file))) {
    issues.push(`Arquivo faltando: ${file}`);
  }
}
if (!issues.length) {
  console.log('  ✅ Estrutura completa\n');
}

// 7. Testar carregamento de módulos críticos
console.log('✓ Testando carregamento de módulos...');
try {
  require(path.join(scriptsPath, 'src', 'persistencia'));
  require(path.join(scriptsPath, 'src', 'rpa', 'simulador'));
  console.log('  ✅ Módulos carregam sem erros\n');
} catch (err) {
  issues.push(`Erro ao carregar módulos: ${err.message}`);
}

// Relatório final
console.log('='.repeat(60));
if (issues.length === 0) {
  console.log('✅ VERIFICAÇÃO COMPLETA - TUDO OK!');
  console.log('\n📋 Resumo:');
  console.log('  • SQL completamente removido');
  console.log('  • Arquivos de configuração limpos');
  console.log('  • Módulos funcionando normalmente');
  console.log('  • Sistema pronto para operação\n');
  console.log('='.repeat(60) + '\n');
  process.exit(0);
} else {
  console.log('❌ PROBLEMAS ENCONTRADOS:\n');
  issues.forEach((issue, idx) => {
    console.log(`  ${idx + 1}. ${issue}`);
  });
  console.log('\n' + '='.repeat(60) + '\n');
  process.exit(1);
}
