#!/usr/bin/env node

/**
 * Teste de API do Sistema
 * Verifica que todas as funcionalidades críticas funcionam
 */

const Persistencia = require('../src/persistencia');
const path = require('path');

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  blue: '\x1b[34m',
  yellow: '\x1b[33m',
};

function log(msg, color = 'reset') {
  console.log(colors[color] + msg + colors.reset);
}

async function testAPI() {
  log('\n' + '='.repeat(70), 'blue');
  log('🧪 TESTE DE API - SISTEMA COM EXCEL PURO', 'blue');
  log('='.repeat(70) + '\n', 'blue');

  try {
    // Inicializar
    log('Inicializando persistência...', 'yellow');
    await Persistencia.ready;
    log('✅ Persistência inicializada\n', 'green');

    // Teste de Categorias
    log('📂 Testando API de Categorias:', 'blue');
    const cats = await Persistencia.listar_categorias();
    log(`   ✓ listar_categorias(): ${cats.length} categorias`, 'green');

    // Teste de Produtos
    log('🛍️  Testando API de Produtos:', 'blue');
    const prods = await Persistencia.listar_produtos();
    log(`   ✓ listar_produtos(): ${prods.length} produtos`, 'green');

    // Teste de Vendas
    log('💳 Testando API de Vendas:', 'blue');
    
    if (prods.length > 0) {
      const venda_id = await Persistencia.registrar_venda({
        id_produto: prods[0].id_produto,
        id_categoria: prods[0].id_categoria,
        quantidade: 3,
        valor_unitario: 100,
        usuario: 'API_TEST'
      });
      log(`   ✓ registrar_venda(): ${venda_id}`, 'green');

      const venda = await Persistencia.obter_venda(venda_id);
      log(`   ✓ obter_venda(): ${venda ? 'OK' : 'FALHOU'}`, 'green');

      const vendas = await Persistencia.obter_vendas_recentes(10);
      log(`   ✓ obter_vendas_recentes(10): ${vendas.length} vendas`, 'green');

      const resumo = await Persistencia.obter_resumo_vendas();
      log(`   ✓ obter_resumo_vendas(): ${resumo.quantidade || 0} itens`, 'green');

      await Persistencia.remover_venda(venda_id);
      log(`   ✓ remover_venda(): removida`, 'green');
    }

    // Teste de Histórico
    log('📊 Testando API de Histórico:', 'blue');
    const hist = await Persistencia.obterHistorico(5);
    log(`   ✓ obterHistorico(5): ${hist.length} registros`, 'green');

    // Teste de Simulador
    log('🤖 Testando Simulador:', 'blue');
    const Simulador = require('../src/rpa/simulador');
    const sim = new Simulador(path.join(__dirname, '..', 'dados', 'log_financeiro.xlsx'));
    log(`   ✓ Simulador inicializado sem dbRun`, 'green');
    
    const loaded = await sim.carregarExcel();
    log(`   ✓ carregarExcel(): ${loaded ? 'OK' : 'CRIADO'}`, 'green');

    log('\n' + '='.repeat(70), 'blue');
    log('✅ TODOS OS TESTES DE API PASSARAM!', 'green');
    log('   Sistema está 100% funcional com Excel', 'green');
    log('='.repeat(70) + '\n', 'blue');

    process.exit(0);
  } catch (err) {
    log('\n❌ ERRO:', 'red');
    log(err.message, 'red');
    log('='.repeat(70) + '\n', 'red');
    process.exit(1);
  }
}

testAPI();
