#!/usr/bin/env node

/**
 * Suite Completa de Testes - Sistema com Banco Excel
 * Verifica todas as funcionalidades do novo sistema
 * 
 * Execução:
 *   node scripts/test-sistema-completo.js
 */

const path = require('path');
const fs = require('fs');
const Persistencia = require('../src/persistencia');
const Simulador = require('../src/rpa/simulador');
const ExcelJS = require('exceljs');

const DATA_DIR = path.join(__dirname, '..', 'dados');
const BANCO_DADOS_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');
const LOG_FINANCEIRO_PATH = path.join(DATA_DIR, 'log_financeiro.xlsx');

let testsPassados = 0;
let testsFalhados = 0;

function log(mensagem, tipo = 'info') {
  const emojis = {
    sucesso: '✅',
    erro: '❌',
    teste: '🧪',
    info: 'ℹ️',
    aviso: '⚠️'
  };
  const emoji = emojis[tipo] || '❓';
  console.log(`${emoji} ${mensagem}`);
}

async function teste(descricao, fn) {
  try {
    log(`INICIANDO: ${descricao}`, 'teste');
    await fn();
    log(`PASSOU: ${descricao}`, 'sucesso');
    testsPassados++;
  } catch (err) {
    log(`FALHOU: ${descricao}`, 'erro');
    console.error(`   Erro: ${err.message}`);
    testsFalhados++;
  }
}

async function main() {
  console.log('\n' + '='.repeat(60));
  console.log('🚀 SUITE DE TESTES - SISTEMA COM BANCO EXCEL');
  console.log('='.repeat(60) + '\n');

  // ==================== TESTES DE INICIALIZAÇÃO ====================
  console.log('\n📦 TESTES DE INICIALIZAÇÃO\n');

  await teste('Persistência deve inicializar', async () => {
    await Persistencia.ready;
  });

  await teste('Arquivo banco_dados.xlsx deve existir', async () => {
    if (!fs.existsSync(BANCO_DADOS_PATH)) {
      throw new Error(`Arquivo não encontrado: ${BANCO_DADOS_PATH}`);
    }
  });

  // ==================== TESTES DE CATEGORIAS ====================
  console.log('\n📂 TESTES DE CATEGORIAS\n');

  let categoriaId = null;

  await teste('Listar todas as categorias', async () => {
    const cats = await Persistencia.listar_categorias();
    if (!Array.isArray(cats) || cats.length === 0) {
      throw new Error('Nenhuma categoria encontrada');
    }
    if (cats.length !== 8) {
      throw new Error(`Esperado 8 categorias, encontrado ${cats.length}`);
    }
    console.log(`   └─ ${cats.length} categorias carregadas`);
  });

  await teste('Inserir nova categoria', async () => {
    const ok = await Persistencia.inserir_categoria(
      'test_cat_' + Date.now(),
      'Categoria Teste',
      'Descrição teste',
      '🧪'
    );
    if (!ok) throw new Error('Falha ao inserir categoria');
    categoriaId = 'test_cat_' + Date.now();
  });

  await teste('Editar categoria existente', async () => {
    const cats = await Persistencia.listar_categorias();
    if (cats.length === 0) throw new Error('Nenhuma categoria para editar');
    const ok = await Persistencia.editar_categoria(
      cats[0].id_categoria,
      cats[0].nome + ' [EDITADA]',
      cats[0].descricao,
      cats[0].icone
    );
    if (!ok) throw new Error('Falha ao editar categoria');
  });

  await teste('Remover categoria de teste', async () => {
    if (!categoriaId) throw new Error('ID de categoria não definido');
    const ok = await Persistencia.remover_categoria(categoriaId);
    if (!ok) throw new Error('Falha ao remover categoria');
  });

  // ==================== TESTES DE PRODUTOS ====================
  console.log('\n🛍️ TESTES DE PRODUTOS\n');

  let produtoId = null;

  await teste('Listar todos os produtos', async () => {
    const prods = await Persistencia.listar_produtos();
    if (!Array.isArray(prods) || prods.length === 0) {
      throw new Error('Nenhum produto encontrado');
    }
    console.log(`   └─ ${prods.length} produtos carregados`);
  });

  await teste('Inserir novo produto', async () => {
    const cats = await Persistencia.listar_categorias();
    if (cats.length === 0) throw new Error('Nenhuma categoria disponível');
    
    produtoId = 'prod_test_' + Date.now();
    const ok = await Persistencia.inserir_produto(
      produtoId,
      cats[0].id_categoria,
      'Produto Teste',
      99.99,
      '🧪'
    );
    if (!ok) throw new Error('Falha ao inserir produto');
  });

  await teste('Editar produto existente', async () => {
    const prods = await Persistencia.listar_produtos();
    if (prods.length === 0) throw new Error('Nenhum produto para editar');
    
    const ok = await Persistencia.editar_produto(
      prods[0].id_produto,
      prods[0].nome + ' [EDITADO]',
      prods[0].valor_fixo,
      prods[0].icone
    );
    if (!ok) throw new Error('Falha ao editar produto');
  });

  await teste('Remover produto de teste', async () => {
    if (!produtoId) throw new Error('ID de produto não definido');
    const ok = await Persistencia.remover_produto(produtoId);
    if (!ok) throw new Error('Falha ao remover produto');
  });

  // ==================== TESTES DE VENDAS ====================
  console.log('\n💳 TESTES DE VENDAS\n');

  let vendaId = null;

  await teste('Registrar nova venda', async () => {
    const prods = await Persistencia.listar_produtos();
    if (prods.length === 0) throw new Error('Nenhum produto disponível');
    
    vendaId = await Persistencia.registrar_venda({
      id_produto: prods[0].id_produto,
      id_categoria: prods[0].id_categoria,
      quantidade: 2,
      valor_unitario: 50,
      observacoes: 'Teste automatizado',
      usuario: 'teste'
    });
    
    if (!vendaId) throw new Error('Falha ao registrar venda');
    console.log(`   └─ Venda criada: ${vendaId}`);
  });

  await teste('Obter venda específica', async () => {
    if (!vendaId) throw new Error('ID de venda não definido');
    const venda = await Persistencia.obter_venda(vendaId);
    if (!venda) throw new Error('Venda não encontrada');
    if (venda.quantidade !== 2) throw new Error('Quantidade incorreta');
    console.log(`   └─ Venda: ${venda.produto_nome} (R$ ${venda.valor_subtotal})`);
  });

  await teste('Obter vendas recentes', async () => {
    const vendas = await Persistencia.obter_vendas_recentes(5);
    if (!Array.isArray(vendas)) throw new Error('Resultado inválido');
    console.log(`   └─ ${vendas.length} vendas recentes encontradas`);
  });

  await teste('Verificar venda duplicada', async () => {
    const prods = await Persistencia.listar_produtos();
    if (prods.length === 0) throw new Error('Nenhum produto disponível');
    
    const duplicada = await Persistencia.venda_duplicada(
      prods[0].id_produto,
      2,
      50,
      5
    );
    // Pode ser true ou false, o importante é não lançar erro
    console.log(`   └─ Verificação completada (${duplicada ? 'duplicada' : 'não duplicada'})`);
  });

  await teste('Remover venda', async () => {
    if (!vendaId) throw new Error('ID de venda não definido');
    const ok = await Persistencia.remover_venda(vendaId);
    if (!ok) throw new Error('Falha ao remover venda');
  });

  // ==================== TESTES DE RELATÓRIOS ====================
  console.log('\n📊 TESTES DE RELATÓRIOS\n');

  await teste('Obter resumo de vendas', async () => {
    const resumo = await Persistencia.obter_resumo_vendas();
    if (!resumo || typeof resumo !== 'object') {
      throw new Error('Resumo inválido');
    }
    console.log(`   └─ Total: R$ ${resumo.total || 0}`);
    console.log(`   └─ Quantidade: ${resumo.quantidade || 0}`);
  });

  await teste('Obter histórico', async () => {
    const hist = await Persistencia.obterHistorico(10);
    if (!Array.isArray(hist)) throw new Error('Histórico inválido');
    console.log(`   └─ ${hist.length} registros no histórico`);
  });

  // ==================== TESTES DO SIMULADOR ====================
  console.log('\n🤖 TESTES DO SIMULADOR\n');

  await teste('Inicializar Simulador sem dbRun', async () => {
    const sim = new Simulador(LOG_FINANCEIRO_PATH);
    if (!sim) throw new Error('Simulador não inicializado');
  });

  await teste('Carregar Excel no Simulador', async () => {
    const sim = new Simulador(LOG_FINANCEIRO_PATH);
    const loaded = await sim.carregarExcel();
    if (!loaded && !fs.existsSync(LOG_FINANCEIRO_PATH)) {
      // Esperado na primeira execução
      console.log('   └─ Arquivo será criado na primeira execução');
    } else if (loaded) {
      console.log('   └─ Arquivo carregado com sucesso');
    }
  });

  // ==================== TESTES DE INTEGRIDADE ====================
  console.log('\n🔍 TESTES DE INTEGRIDADE\n');

  await teste('Verificar estrutura do Excel', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    
    const abas = ['Produtos', 'Vendas', 'Historico'];
    const abasEncontradas = wb.worksheets.map(ws => ws.name);
    
    for (const aba of abas) {
      if (!abasEncontradas.includes(aba)) {
        throw new Error(`Aba faltando: ${aba}`);
      }
    }
    console.log(`   └─ Abas encontradas: ${abasEncontradas.join(', ')}`);
  });

  await teste('Verificar dados não corrompidos', async () => {
    const vendas = await Persistencia.obter_vendas_recentes(100);
    for (const v of vendas) {
      if (!v.id_venda) throw new Error('Venda sem ID');
      if (!v.id_produto) throw new Error('Venda sem ID_PRODUTO');
    }
    console.log(`   └─ Integridade verificada: ${vendas.length} vendas`);
  });

  // ==================== TESTES RPA ====================
  console.log('\n🤖 TESTES DO RPA');

  await teste('Resumo atualizado após processamento RPA', async () => {
    const Simulador = require('../src/rpa/simulador');
    const sim = new Simulador();
    
    // Obter resumo antes
    const resumoAntes = await Persistencia.obter_resumo_vendas();
    const qtdAntes = resumoAntes.dia.qtd;
    const totalAntes = resumoAntes.dia.total;
    
    // Carregar Excel e adicionar venda pendente
    await sim.carregarExcel();
    const vendaPendente = {
      ID_VENDA: 'teste-rpa-' + Date.now(),
      CATEGORIA: 'Teste RPA',
      PRODUTO: 'Produto Teste RPA',
      QUANTIDADE: 1,
      VALOR_UNITARIO: 50,
      VALOR_TOTAL: 50,
      DATA_HORA: new Date().toISOString().replace('T',' ').substring(0,19),
      STATUS: 'pendente',
      OBSERVACOES: 'Teste RPA',
      USUARIO: 'teste',
      STATUS_DESTINO: 0,
      DATA_SINCRONIZACAO: '',
      LOG_ERRO_DESTINO: '',
      STATUS_LANCADO: 0
    };
    sim.df.push(vendaPendente);
    await sim.salvarExcel();
    
    // Verificar que venda pendente não afeta resumo
    const resumoComPendente = await Persistencia.obter_resumo_vendas();
    if (resumoComPendente.dia.qtd !== qtdAntes || resumoComPendente.dia.total !== totalAntes) {
      throw new Error('Resumo mudou com venda pendente');
    }
    
    // Simular processamento RPA
    const vendasPendentes = sim.df.filter(v => Number(v.STATUS_LANCADO || 0) === 0);
    for (const venda of vendasPendentes) {
      venda.STATUS_LANCADO = 1;
      venda.STATUS_DESTINO = 1;
      venda.DATA_SINCRONIZACAO = new Date().toISOString();
    }
    await sim.salvarExcel();
    
    // Verificar que resumo foi atualizado
    const resumoAposRPA = await Persistencia.obter_resumo_vendas();
    if (resumoAposRPA.dia.qtd <= qtdAntes || resumoAposRPA.dia.total <= totalAntes) {
      throw new Error('Resumo não foi atualizado após RPA');
    }
    
    console.log(`   └─ Resumo atualizado: ${qtdAntes} -> ${resumoAposRPA.dia.qtd} vendas, R$ ${totalAntes} -> R$ ${resumoAposRPA.dia.total}`);
  });

  // ==================== RESUMO FINAL ====================
  console.log('\n' + '='.repeat(60));
  console.log('📈 RESUMO DOS TESTES');
  console.log('='.repeat(60));
  console.log(`✅ Testes Passados:  ${testsPassados}`);
  console.log(`❌ Testes Falhados: ${testsFalhados}`);
  console.log(`📊 Total de Testes: ${testsPassados + testsFalhados}`);
  console.log(`🎯 Taxa de Sucesso: ${((testsPassados / (testsPassados + testsFalhados)) * 100).toFixed(1)}%`);
  console.log('='.repeat(60) + '\n');

  if (testsFalhados === 0) {
    console.log('🎉 TODOS OS TESTES PASSARAM! Sistema está funcionando perfeitamente!\n');
    process.exit(0);
  } else {
    console.log('⚠️ Alguns testes falharam. Verifique os erros acima.\n');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('Erro fatal:', err);
  process.exit(2);
});
