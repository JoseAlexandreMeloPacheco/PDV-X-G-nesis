/**
 * Script de teste para validar a inicialização do banco de dados e arquivos
 * Este script simula o que acontece quando o instalador é executado
 */

const fs = require('fs');
const path = require('path');

console.log('🔍 Iniciando testes de inicialização...\n');

// Simular diretório de dados do usuário
const testDir = path.join(__dirname, '..', 'dados');
process.env.DATA_DIR = testDir;

console.log(`📁 Diretório de dados: ${testDir}`);

// Criar diretório se não existir
if (!fs.existsSync(testDir)) {
  fs.mkdirSync(testDir, { recursive: true });
  console.log('✅ Diretório criado');
}

// Teste 1: Carregar ExcelJS e criar arquivo
console.log('\n📊 Teste 1: Inicializando ExcelJS...');
try {
  const ExcelJS = require('exceljs');
  const excelPath = path.join(testDir, 'log_financeiro.xlsx');
  
  if (!fs.existsSync(excelPath)) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Log Financeiro');
    const header = ['ID_VENDA','CATEGORIA','PRODUTO','QUANTIDADE','VALOR_UNITARIO','VALOR_TOTAL','DATA_HORA','STATUS','OBSERVACOES','USUARIO','STATUS_DESTINO','DATA_SINCRONIZACAO','LOG_ERRO_DESTINO','STATUS_LANCADO'];
    ws.addRow(header);
    wb.xlsx.writeFileSync(excelPath);
    console.log('✅ Arquivo Excel criado:', excelPath);
  } else {
    console.log('✅ Arquivo Excel já existe:', excelPath);
  }
} catch (err) {
  console.error('❌ Erro ao inicializar Excel:', err.message);
  process.exit(1);
}

// Teste 2: Verificar novo banco de dados Excel
console.log('\n💾 Teste 2: Verificando arquivo banco_dados.xlsx...');
try {
  const bancoDadosPath = path.join(testDir, 'banco_dados.xlsx');
  if (fs.existsSync(bancoDadosPath)) {
    console.log('✅ Arquivo banco_dados.xlsx encontrado');
    const ExcelJS = require('exceljs');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(bancoDadosPath);
    const planilhas = wb.worksheets.map(ws => ws.name);
    console.log('✅ Planilhas disponíveis:', planilhas.join(', '));
  } else {
    console.log('ℹ️ Arquivo banco_dados.xlsx será criado na primeira execução');
  }
} catch (err) {
  console.error('❌ Erro ao verificar banco_dados.xlsx:', err.message);
  process.exit(1);
}

// Teste 3: Carregar módulo Persistencia
console.log('\n🔧 Teste 3: Carregando módulo Persistencia...');
try {
  const Persistencia = require('../src/persistencia');
    console.log('✅ Módulo Persistencia carregado');
    
    // Aguardar inicialização do banco
    await Persistencia.ready;
    console.log('✅ Banco de dados Persistencia inicializado');
    
  } catch (err) {
    console.error('❌ Erro ao carregar Persistencia:', err.message);
    process.exit(1);
  }

  // Teste 4: Carregar Simulador
  console.log('\n🎬 Teste 4: Carregando Simulador...');
  try {
    const SimuladorClass = require('../src/rpa/simulador');
    const excelPath = path.join(testDir, 'log_financeiro.xlsx');
    const simulador = new SimuladorClass(excelPath);
    console.log('✅ Simulador criado com sucesso');
    
  } catch (err) {
    console.error('❌ Erro ao criar Simulador:', err.message);
    process.exit(1);
  }

  console.log('\n✅ TODOS OS TESTES PASSARAM!');
  console.log('O programa está pronto para ser instalado via o instalador NSIS.');
  process.exit(0);
})();
