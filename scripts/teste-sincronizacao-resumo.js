#!/usr/bin/env node

/**
 * TESTE DE VALIDAÇÃO - SINCRONIZAÇÃO RESUMO + RPA
 * 
 * Este script testa se o fluxo de sincronização está funcionando corretamente
 * Executar: node scripts/teste-sincronizacao-resumo.js
 */

const path = require('path');
const fs = require('fs');

// Configurar DATA_DIR
const DATA_DIR = path.join(__dirname, '..', 'dados');
process.env.DATA_DIR = DATA_DIR;

const ExcelJS = require('exceljs');

const BANCO_DADOS_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');
const LOG_FINANCEIRO_PATH = path.join(DATA_DIR, 'log_financeiro.xlsx');

console.log('🧪 INICIANDO TESTE DE SINCRONIZAÇÃO\n');
console.log('📁 DATA_DIR:', DATA_DIR);
console.log('📊 Banco:', BANCO_DADOS_PATH);
console.log('📋 Log:', LOG_FINANCEIRO_PATH);

// ============================================
// TESTE 1: Verificar arquivos existem
// ============================================
async function teste1() {
  console.log('\n✏️ TESTE 1: Verificar se arquivos existem');
  
  const bancoCriado = fs.existsSync(BANCO_DADOS_PATH);
  const logCriado = fs.existsSync(LOG_FINANCEIRO_PATH);
  
  console.log(`  Banco dados existe: ${bancoCriado ? '✅' : '❌'}`);
  console.log(`  Log financeiro existe: ${logCriado ? '✅' : '❌'}`);
  
  return bancoCriado && logCriado;
}

// ============================================
// TESTE 2: Verificar estrutura dos arquivos
// ============================================
async function teste2() {
  console.log('\n✏️ TESTE 2: Verificar estrutura dos arquivos');
  
  try {
    // Verificar banco
    const wb1 = new ExcelJS.Workbook();
    await wb1.xlsx.readFile(BANCO_DADOS_PATH);
    const wsVendas = wb1.getWorksheet('Vendas');
    console.log(`  Banco - Aba Vendas: ${wsVendas ? '✅' : '❌'}`);
    
    // Verificar log
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const wsLog = wb2.getWorksheet('Log Financeiro');
    console.log(`  Log - Aba Log Financeiro: ${wsLog ? '✅' : '❌'}`);
    
    return wsVendas && wsLog;
  } catch (e) {
    console.error(`  ❌ Erro ao ler arquivos: ${e.message}`);
    return false;
  }
}

// ============================================
// TESTE 3: Adicionar vendas de teste
// ============================================
async function teste3() {
  console.log('\n✏️ TESTE 3: Adicionar vendas de teste');
  
  try {
    const LogFinanceiro = require('../src/log');
    
    // Criar 3 vendas de teste
    const vendas = [
      {
        ID_VENDA: 'TESTE001',
        CATEGORIA: 'Teste',
        PRODUTO: 'Produto A',
        QUANTIDADE: 1,
        VALOR_UNITARIO: 10.00,
        VALOR_TOTAL: 10.00,
        DATA_HORA: new Date().toISOString().replace('T', ' ').substring(0, 19),
        STATUS: 'PENDENTE',
        OBSERVACOES: 'Venda de teste',
        USUARIO: 'teste',
        STATUS_DESTINO: 0,
        STATUS_LANCADO: 0
      },
      {
        ID_VENDA: 'TESTE002',
        CATEGORIA: 'Teste',
        PRODUTO: 'Produto B',
        QUANTIDADE: 1,
        VALOR_UNITARIO: 20.00,
        VALOR_TOTAL: 20.00,
        DATA_HORA: new Date().toISOString().replace('T', ' ').substring(0, 19),
        STATUS: 'PENDENTE',
        OBSERVACOES: 'Venda de teste',
        USUARIO: 'teste',
        STATUS_DESTINO: 0,
        STATUS_LANCADO: 0
      },
      {
        ID_VENDA: 'TESTE003',
        CATEGORIA: 'Teste',
        PRODUTO: 'Produto C',
        QUANTIDADE: 1,
        VALOR_UNITARIO: 30.00,
        VALOR_TOTAL: 30.00,
        DATA_HORA: new Date().toISOString().replace('T', ' ').substring(0, 19),
        STATUS: 'PENDENTE',
        OBSERVACOES: 'Venda de teste',
        USUARIO: 'teste',
        STATUS_DESTINO: 0,
        STATUS_LANCADO: 0
      }
    ];
    
    for (const v of vendas) {
      await LogFinanceiro.adicionarVenda(v);
    }
    
    console.log(`  ✅ Adicionadas ${vendas.length} vendas de teste`);
    return true;
  } catch (e) {
    console.error(`  ❌ Erro ao adicionar vendas: ${e.message}`);
    return false;
  }
}

// ============================================
// TESTE 4: Verificar vendas pendentes
// ============================================
async function teste4() {
  console.log('\n✏️ TESTE 4: Verificar vendas pendentes');
  
  try {
    const LogFinanceiro = require('../src/log');
    const pendentes = await LogFinanceiro.lerVendasPendentes();
    
    console.log(`  ✅ Encontradas ${pendentes.length} vendas pendentes`);
    pendentes.forEach(v => {
      console.log(`    - ${v.ID_VENDA}: ${v.PRODUTO} (R$ ${v.VALOR_TOTAL})`);
    });
    
    return pendentes.length > 0;
  } catch (e) {
    console.error(`  ❌ Erro ao ler vendas: ${e.message}`);
    return false;
  }
}

// ============================================
// TESTE 5: Verificar resumo ANTES do RPA
// ============================================
async function teste5() {
  console.log('\n✏️ TESTE 5: Verificar resumo ANTES do RPA');
  
  try {
    const Persistencia = require('../src/persistencia');
    const persistencia = new Persistencia();
    
    const resumo = await persistencia.obter_resumo_vendas();
    
    console.log('  Resumo financeiro (antes):');
    console.log(`    - Dia: R$ ${resumo.dia.total.toFixed(2)} (${resumo.dia.qtd} vendas)`);
    console.log(`    - Semana: R$ ${resumo.semana.total.toFixed(2)} (${resumo.semana.qtd} vendas)`);
    console.log(`    - Mês: R$ ${resumo.mes.total.toFixed(2)} (${resumo.mes.qtd} vendas)`);
    
    return resumo.dia.total === 0; // Antes do RPA, nenhuma foi lançada
  } catch (e) {
    console.error(`  ❌ Erro ao obter resumo: ${e.message}`);
    return false;
  }
}

// ============================================
// TESTE 6: Executar RPA
// ============================================
async function teste6() {
  console.log('\n✏️ TESTE 6: Executar processamento RPA');
  
  try {
    const Sincronizacao = require('../src/sincronizacao');
    
    const resultado = await Sincronizacao.processarVendasPendentes((progress) => {
      console.log(`  [${progress.posicao}/${progress.total}] ${progress.mensagem}`);
    });
    
    console.log(`  ✅ RPA concluído:`);
    console.log(`    - Total: ${resultado.total}`);
    console.log(`    - Sucessos: ${resultado.sucesso}`);
    console.log(`    - Erros: ${resultado.erro}`);
    
    return resultado.ok && resultado.sucesso > 0;
  } catch (e) {
    console.error(`  ❌ Erro ao executar RPA: ${e.message}`);
    return false;
  }
}

// ============================================
// TESTE 7: Verificar resumo DEPOIS do RPA
// ============================================
async function teste7() {
  console.log('\n✏️ TESTE 7: Verificar resumo DEPOIS do RPA');
  
  try {
    const Persistencia = require('../src/persistencia');
    
    // Invalidar cache para forçar leitura
    const persistencia = new Persistencia();
    persistencia.invalidarCache();
    
    const resumo = await persistencia.obter_resumo_vendas();
    
    console.log('  Resumo financeiro (depois):');
    console.log(`    - Dia: R$ ${resumo.dia.total.toFixed(2)} (${resumo.dia.qtd} vendas)`);
    console.log(`    - Semana: R$ ${resumo.semana.total.toFixed(2)} (${resumo.semana.qtd} vendas)`);
    console.log(`    - Mês: R$ ${resumo.mes.total.toFixed(2)} (${resumo.mes.qtd} vendas)`);
    
    // Deve ter valores agora (60 = 10 + 20 + 30)
    const valorEsperado = 60;
    const passou = resumo.dia.total === valorEsperado && resumo.dia.qtd === 3;
    
    if (passou) {
      console.log(`  ✅ Resumo atualizado corretamente (R$ ${valorEsperado})`);
    } else {
      console.log(`  ❌ Resumo incorreto! Esperado R$ ${valorEsperado}, obteve R$ ${resumo.dia.total}`);
    }
    
    return passou;
  } catch (e) {
    console.error(`  ❌ Erro ao obter resumo: ${e.message}`);
    return false;
  }
}

// ============================================
// EXECUTAR TODOS OS TESTES
// ============================================
async function executarTestes() {
  const resultados = [];
  
  try {
    resultados.push(await teste1());
    resultados.push(await teste2());
    resultados.push(await teste3());
    resultados.push(await teste4());
    resultados.push(await teste5());
    resultados.push(await teste6());
    resultados.push(await teste7());
  } catch (e) {
    console.error('\n❌ Erro geral durante testes:', e);
  }
  
  // Resumo final
  const passaram = resultados.filter(r => r).length;
  const total = resultados.length;
  
  console.log('\n' + '='.repeat(50));
  console.log(`📊 RESULTADO: ${passaram}/${total} testes passaram`);
  console.log('='.repeat(50));
  
  if (passaram === total) {
    console.log('✅ TODOS OS TESTES PASSARAM!');
    console.log('A sincronização entre Resumo e RPA está funcionando corretamente.');
  } else {
    console.log('❌ Alguns testes falharam. Verifique os logs acima.');
  }
}

executarTestes();
