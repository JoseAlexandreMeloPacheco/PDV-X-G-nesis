#!/usr/bin/env node

/**
 * Script de Teste - Sincronização PDV ↔ Log Financeiro
 * 
 * Testa:
 * 1. ✅ Deleção sincronizada de venda individual
 * 2. ✅ Limpeza do log_financeiro
 * 3. ✅ Limpeza completa (banco + log)
 * 
 * Uso: node scripts/test-sincronizacao.js
 */

const path = require('path');
const ExcelJS = require('exceljs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'dados');
const BANCO_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');
const LOG_PATH = path.join(DATA_DIR, 'log_financeiro.xlsx');

const Persistencia = require('../src/persistencia');
const LogFinanceiro = require('../src/log');

let testsPassed = 0;
let testsFailed = 0;

/**
 * Lê quantidade de vendas em um arquivo Excel
 */
async function contarVendas(arquivoPath) {
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(arquivoPath);
    const ws = wb.getWorksheet(arquivoPath === BANCO_PATH ? 'Vendas' : 'Log Financeiro');
    
    if (!ws) return 0;
    
    // Contar linhas (excluindo cabeçalho)
    let count = 0;
    ws.eachRow((row, rowNumber) => {
      if (rowNumber > 1 && row.getCell(1).value) {
        count++;
      }
    });
    return count;
  } catch (err) {
    console.error(`❌ Erro ao contar vendas em ${arquivoPath}:`, err.message);
    return -1;
  }
}

/**
 * Teste 1: Sincronização de Deleção
 */
async function teste1_SincronizacaoDeleção() {
  console.log('\n📋 TESTE 1: Sincronização de Deleção Individual');
  console.log('─'.repeat(50));
  
  try {
    // 1. Criar uma venda de teste
    console.log('  1. Criando venda de teste...');
    const result = await Persistencia.registrar_venda({
      id_produto: 'teste-prod-001',
      id_categoria: 'teste-cat-001',
      quantidade: 5,
      valor_unitario: 10.00,
      observacoes: 'Venda de teste para sincronização',
      usuario: 'tester'
    });
    
    const vendaId = result.id;
    console.log(`     ✅ Venda criada: ${vendaId}`);
    
    // 2. Contar registros antes da deleção
    const bancoBefore = await contarVendas(BANCO_PATH);
    const logBefore = await contarVendas(LOG_PATH);
    console.log(`\n  2. Registros ANTES da deleção:`);
    console.log(`     📊 Banco: ${bancoBefore} vendas`);
    console.log(`     📋 Log: ${logBefore} vendas`);
    
    // 3. Deletar a venda
    console.log(`\n  3. Deletando venda ${vendaId}...`);
    await Persistencia.deletar_venda(vendaId);
    await LogFinanceiro.deletarVenda(vendaId);
    console.log(`     ✅ Venda deletada de ambos os arquivos`);
    
    // 4. Contar registros após deleção
    const bancoAfter = await contarVendas(BANCO_PATH);
    const logAfter = await contarVendas(LOG_PATH);
    console.log(`\n  4. Registros DEPOIS da deleção:`);
    console.log(`     📊 Banco: ${bancoAfter} vendas`);
    console.log(`     📋 Log: ${logAfter} vendas`);
    
    // 5. Validar sincronização
    if (bancoBefore > bancoAfter && logBefore > logAfter) {
      console.log(`\n  ✅ TESTE 1 PASSOU - Ambos decrementaram corretamente`);
      testsPassed++;
      return true;
    } else {
      console.log(`\n  ❌ TESTE 1 FALHOU - Contagens não correspondem`);
      testsFailed++;
      return false;
    }
  } catch (err) {
    console.error(`  ❌ TESTE 1 FALHOU - Erro:`, err.message);
    testsFailed++;
    return false;
  }
}

/**
 * Teste 2: Limpeza do Log
 */
async function teste2_LimpezaLog() {
  console.log('\n📋 TESTE 2: Limpeza do Log Financeiro');
  console.log('─'.repeat(50));
  
  try {
    // 1. Contar vendas no log antes
    const logBefore = await contarVendas(LOG_PATH);
    console.log(`  1. Registros no log ANTES: ${logBefore} vendas`);
    
    // 2. Limpar o log
    console.log(`\n  2. Limpando log_financeiro.xlsx...`);
    await LogFinanceiro.limparTodo();
    console.log(`     ✅ Log limpo`);
    
    // 3. Contar vendas no log depois
    const logAfter = await contarVendas(LOG_PATH);
    console.log(`\n  3. Registros no log DEPOIS: ${logAfter} vendas`);
    
    // 4. Contar vendas no banco (não deve ser afetado)
    const bancoAfter = await contarVendas(BANCO_PATH);
    console.log(`     📊 Banco não afetado: ${bancoAfter} vendas`);
    
    // 5. Validar
    if (logAfter === 0 && bancoAfter > 0) {
      console.log(`\n  ✅ TESTE 2 PASSOU - Log limpo, Banco intacto`);
      testsPassed++;
      return true;
    } else if (logAfter === 0) {
      console.log(`\n  ✅ TESTE 2 PASSOU - Log completamente limpo`);
      testsPassed++;
      return true;
    } else {
      console.log(`\n  ❌ TESTE 2 FALHOU - Log não foi limpo`);
      testsFailed++;
      return false;
    }
  } catch (err) {
    console.error(`  ❌ TESTE 2 FALHOU - Erro:`, err.message);
    testsFailed++;
    return false;
  }
}

/**
 * Teste 3: Limpeza Completa (Banco + Log)
 */
async function teste3_LimpezaCompleta() {
  console.log('\n📋 TESTE 3: Limpeza Completa (Banco + Log)');
  console.log('─'.repeat(50));
  
  try {
    // 1. Criar venda de teste
    console.log(`  1. Criando venda de teste...`);
    await Persistencia.registrar_venda({
      id_produto: 'teste-final-001',
      id_categoria: 'teste-cat-001',
      quantidade: 1,
      valor_unitario: 5.00,
      observacoes: 'Última venda para teste final',
      usuario: 'tester'
    });
    console.log(`     ✅ Venda de teste criada`);
    
    // 2. Contar antes
    const bancoBefore = await contarVendas(BANCO_PATH);
    const logBefore = await contarVendas(LOG_PATH);
    console.log(`\n  2. Registros ANTES de limpar tudo:`);
    console.log(`     📊 Banco: ${bancoBefore} vendas`);
    console.log(`     📋 Log: ${logBefore} vendas`);
    
    // 3. Limpar tudo
    console.log(`\n  3. Limpando TUDO (banco + log)...`);
    await Persistencia.limpar_vendas_todas();
    await LogFinanceiro.limparTodo();
    console.log(`     ✅ Todos os registros deletados`);
    
    // 4. Contar depois
    const bancoAfter = await contarVendas(BANCO_PATH);
    const logAfter = await contarVendas(LOG_PATH);
    console.log(`\n  4. Registros DEPOIS da limpeza:`);
    console.log(`     📊 Banco: ${bancoAfter} vendas`);
    console.log(`     📋 Log: ${logAfter} vendas`);
    
    // 5. Validar
    if (bancoAfter === 0 && logAfter === 0) {
      console.log(`\n  ✅ TESTE 3 PASSOU - Ambos completamente limpos`);
      testsPassed++;
      return true;
    } else {
      console.log(`\n  ❌ TESTE 3 FALHOU - Alguns registros ainda existem`);
      testsFailed++;
      return false;
    }
  } catch (err) {
    console.error(`  ❌ TESTE 3 FALHOU - Erro:`, err.message);
    testsFailed++;
    return false;
  }
}

/**
 * Executar todos os testes
 */
async function executarTestes() {
  console.log('\n╔════════════════════════════════════════════════════╗');
  console.log('║   TESTES DE SINCRONIZAÇÃO PDV ↔ LOG FINANCEIRO    ║');
  console.log('╚════════════════════════════════════════════════════╝');
  
  console.log(`\n🗂️  Diretório de dados: ${DATA_DIR}`);
  console.log(`📊 Arquivo banco: ${BANCO_PATH}`);
  console.log(`📋 Arquivo log: ${LOG_PATH}`);
  
  // Executar testes
  await teste1_SincronizacaoDeleção();
  await teste2_LimpezaLog();
  await teste3_LimpezaCompleta();
  
  // Resumo final
  console.log('\n╔════════════════════════════════════════════════════╗');
  console.log('║                    RESUMO DOS TESTES               ║');
  console.log('╚════════════════════════════════════════════════════╝');
  console.log(`\n✅ Testes passados: ${testsPassed}`);
  console.log(`❌ Testes falhados: ${testsFailed}`);
  console.log(`📊 Total: ${testsPassed + testsFailed}\n`);
  
  if (testsFailed === 0) {
    console.log('🎉 TODOS OS TESTES PASSARAM! Sincronização está funcionando.');
  } else {
    console.log('⚠️  ALGUNS TESTES FALHARAM. Verifique os logs acima.');
    process.exit(1);
  }
}

// Executar
executarTestes().catch(err => {
  console.error('Erro fatal:', err);
  process.exit(1);
});
