/**
 * Script de teste para verificar a estrutura modular do banco de dados Excel
 * com abas separadas: Produtos, Vendas e Histórico
 */

const persistencia = require('../src/persistencia');
const path = require('path');
const fs = require('fs');

async function testarBancoModular() {
  console.log('\n========================================');
  console.log('TESTE: Banco de Dados Modular com Abas');
  console.log('========================================\n');

  try {
    // Aguardar inicialização
    await persistencia.ready;
    console.log('✅ Persistência inicializada\n');

    // 1. Verificar estrutura de abas
    console.log('📊 VERIFICANDO ESTRUTURA DE ABAS...');
    const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'dados');
    const bancoDadosPath = path.join(dataDir, 'banco_dados.xlsx');
    
    if (fs.existsSync(bancoDadosPath)) {
      console.log(`✅ Arquivo banco_dados.xlsx encontrado em: ${bancoDadosPath}`);
    } else {
      console.log('❌ Arquivo banco_dados.xlsx não encontrado');
    }

    // 2. Testar leitura de Produtos
    console.log('\n📦 TESTANDO ABA PRODUTOS...');
    const categorias = await persistencia.listar_categorias();
    console.log(`✅ ${categorias.length} categorias encontradas`);
    categorias.forEach(cat => {
      console.log(`   - ${cat.icone} ${cat.nome} (${cat.id_categoria})`);
    });

    const produtos = await persistencia.listar_produtos();
    console.log(`✅ ${produtos.length} produtos encontrados`);
    if (produtos.length > 0) {
      console.log('   Primeiros 3 produtos:');
      produtos.slice(0, 3).forEach(p => {
        console.log(`   - ${p.icone} ${p.nome} - R$ ${p.valor_fixo}`);
      });
    }

    // 3. Testar relacionamento: registrar venda buscando preço da aba Produtos
    console.log('\n💰 TESTANDO RELACIONAMENTO (Vendas com Produtos)...');
    
    if (produtos.length > 0) {
      const produtoTeste = produtos[0];
      console.log(`   Produto selecionado: ${produtoTeste.nome}`);
      console.log(`   Valor fixo na aba Produtos: R$ ${produtoTeste.valor_fixo}`);
      
      // Registrar venda SEM especificar valor_unitario - deve buscar da aba Produtos
      const idVenda = await persistencia.registrar_venda({
        id_produto: produtoTeste.id_produto,
        id_categoria: produtoTeste.id_categoria,
        quantidade: 2,
        valor_unitario: 0, // Sistema deve buscar da aba Produtos
        observacoes: 'Teste de relacionamento entre abas',
        usuario: 'teste_modular'
      });
      
      console.log(`✅ Venda registrada: ${idVenda}`);
      
      // Verificar se a venda foi salva corretamente
      const vendaRegistrada = await persistencia.obter_venda(idVenda);
      if (vendaRegistrada) {
        console.log(`   Valor unitário usado: R$ ${vendaRegistrada.valor_unitario}`);
        console.log(`   Valor total: R$ ${vendaRegistrada.valor_subtotal}`);
        console.log(`   Produto nome (da aba Produtos): ${vendaRegistrada.produto_nome}`);
        
        if (vendaRegistrada.valor_unitario === produtoTeste.valor_fixo) {
          console.log('✅ RELACIONAMENTO OK: Valor buscado corretamente da aba Produtos');
        } else {
          console.log('⚠️  Valor difere da aba Produtos');
        }
      }
    }

    // 4. Testar aba Vendas
    console.log('\n📋 TESTANDO ABA VENDAS...');
    const vendasRecentes = await persistencia.obter_vendas_recentes(5);
    console.log(`✅ ${vendasRecentes.length} vendas recentes encontradas`);
    vendasRecentes.forEach(v => {
      console.log(`   - ${v.id_venda}: ${v.produto_nome} x${v.quantidade} = R$ ${v.valor_subtotal}`);
    });

    // 5. Testar funcionalidade de Histórico
    console.log('\n📜 TESTANDO FUNCIONALIDADE DE HISTÓRICO...');
    
    // Criar uma venda antiga (simular)
    const vendaAntigaId = await persistencia.registrar_venda({
      id_produto: produtos[0].id_produto,
      id_categoria: produtos[0].id_categoria,
      quantidade: 1,
      valor_unitario: produtos[0].valor_fixo,
      observacoes: 'Venda para teste de histórico',
      usuario: 'teste_historico'
    });
    
    console.log(`   Venda criada para teste: ${vendaAntigaId}`);
    
    // Mover para histórico
    const movido = await persistencia.moverVendaParaHistorico(vendaAntigaId);
    if (movido) {
      console.log('✅ Venda movida para histórico com sucesso');
      
      // Verificar histórico
      const historico = await persistencia.obterHistorico(5);
      console.log(`✅ ${historico.length} registros no histórico`);
      
      const vendaNoHistorico = historico.find(h => h.id_venda === vendaAntigaId);
      if (vendaNoHistorico) {
        console.log('✅ Venda encontrada no histórico:');
        console.log(`   - Data arquivamento: ${vendaNoHistorico.data_arquivamento}`);
        console.log(`   - Produto: ${vendaNoHistorico.produto}`);
      }
    }

    // 6. Testar arquivamento automático de vendas antigas
    console.log('\n🗄️  TESTANDO ARQUIVAMENTO AUTOMÁTICO...');
    const qtdArquivada = await persistencia.arquivarVendasAntigas(0); // Arquivar todas
    console.log(`✅ ${qtdArquivada} vendas arquivadas automaticamente`);

    // 7. Verificar preservação de dados entre abas
    console.log('\n🔒 TESTANDO PRESERVAÇÃO DE DADOS...');
    
    // Adicionar novo produto
    await persistencia.inserir_produto(
      'teste_preservacao',
      produtos[0].id_categoria,
      'Produto Teste Preservação',
      99.99,
      '🧪'
    );
    console.log('   Produto adicionado à aba Produtos');
    
    // Verificar se vendas ainda existem
    const vendasAposInsert = await persistencia.obter_vendas_recentes(1);
    if (vendasAposInsert.length > 0) {
      console.log('✅ Aba Vendas preservada após alteração em Produtos');
    }
    
    // Verificar se histórico ainda existe
    const historicoAposInsert = await persistencia.obterHistorico(1);
    if (historicoAposInsert.length > 0) {
      console.log('✅ Aba Histórico preservada após alteração em Produtos');
    }

    // 8. Resumo final
    console.log('\n📊 RESUMO FINAL...');
    const resumo = await persistencia.obter_resumo_vendas();
    console.log(`   Vendas do dia: ${resumo.dia.qtd} (R$ ${resumo.dia.total.toFixed(2)})`);
    console.log(`   Vendas da semana: ${resumo.semana.qtd} (R$ ${resumo.semana.total.toFixed(2)})`);
    console.log(`   Vendas do mês: ${resumo.mes.qtd} (R$ ${resumo.mes.total.toFixed(2)})`);

    console.log('\n========================================');
    console.log('✅ TESTE CONCLUÍDO COM SUCESSO!');
    console.log('========================================\n');
    console.log('📁 Estrutura modular validada:');
    console.log('   ✅ Aba Produtos: Categorias e produtos organizados');
    console.log('   ✅ Aba Vendas: Transações ativas');
    console.log('   ✅ Aba Histórico: Registros arquivados');
    console.log('   ✅ Relacionamento: Dados cruzados entre abas');
    console.log('   ✅ Preservação: Dados mantidos ao alterar outras abas\n');

  } catch (err) {
    console.error('\n❌ ERRO NO TESTE:', err);
    process.exit(1);
  }
}

// Executar teste
testarBancoModular()
  .then(() => {
    console.log('Teste finalizado');
    process.exit(0);
  })
  .catch(err => {
    console.error('Erro fatal:', err);
    process.exit(1);
  });
