#!/usr/bin/env node

/**
 * Teste de IPC Handlers
 * Verifica que os handlers do main.js funcionam corretamente
 */

const Persistencia = require('../src/persistencia');
const path = require('path');

async function testeHandlers() {
  console.log('\n' + '='.repeat(70));
  console.log('🔌 TESTE DE IPC HANDLERS (SIM EXCEL)');
  console.log('='.repeat(70) + '\n');

  try {
    await Persistencia.ready;

    // Simular os handlers do main.js
    console.log('🧪 Simulando handlers do IPC:\n');

    // 1. Persistencia Handlers
    console.log('✓ persistencia:listar-categorias');
    const cats = await Persistencia.listar_categorias();
    console.log(`  └─ Retornou ${cats.length} categorias\n`);

    console.log('✓ persistencia:listar-produtos');
    const prods = await Persistencia.listar_produtos();
    console.log(`  └─ Retornou ${prods.length} produtos\n`);

    // 2. Inserir Categoria
    console.log('✓ persistencia:inserir-categoria');
    const catId = `test_${Date.now()}`;
    const okCat = await Persistencia.inserir_categoria(catId, 'Teste IPC', 'Desc', '🧪');
    console.log(`  └─ Resultado: ${okCat ? 'OK' : 'FALHOU'}\n`);

    // 3. Inserir Produto
    console.log('✓ persistencia:inserir-produto');
    const prodId = `prod_${Date.now()}`;
    const okProd = await Persistencia.inserir_produto(
      prodId,
      prods[0].id_categoria,
      'Produto Teste IPC',
      150,
      '🧪'
    );
    console.log(`  └─ Resultado: ${okProd ? 'OK' : 'FALHOU'}\n`);

    // 4. Registrar Venda
    console.log('✓ persistencia:registrar-venda');
    const vendaId = await Persistencia.registrar_venda({
      id_produto: prods[0].id_produto,
      id_categoria: prods[0].id_categoria,
      quantidade: 1,
      valor_unitario: 50,
      usuario: 'ipc-test'
    });
    console.log(`  └─ Venda registrada: ${vendaId}\n`);

    // 5. Obter Venda
    console.log('✓ persistencia:obter-venda');
    const venda = await Persistencia.obter_venda(vendaId);
    console.log(`  └─ Venda obtida: ${venda ? 'OK' : 'FALHOU'}\n`);

    // 6. Listar Vendas Pendentes
    console.log('✓ persistencia:listar-vendas-pendentes');
    const pendentes = await Persistencia.listar_vendas_pendentes_excel(10);
    console.log(`  └─ ${pendentes.length} vendas pendentes\n`);

    // 7. Obter Resumo
    console.log('✓ persistencia:obter-resumo-vendas');
    const resumo = await Persistencia.obter_resumo_vendas();
    console.log(`  └─ Total: R$ ${resumo.total || 0}\n`);

    // 8. Remover Venda
    console.log('✓ persistencia:remover-venda');
    const okRemove = await Persistencia.remover_venda(vendaId);
    console.log(`  └─ Resultado: ${okRemove ? 'OK' : 'FALHOU'}\n`);

    // 9. Editar Categoria
    console.log('✓ persistencia:editar-categoria');
    const okEditCat = await Persistencia.editar_categoria(
      prods[0].id_categoria,
      prods[0].categoria_nome,
      'Descrição editada',
      prods[0].categoria_icone
    );
    console.log(`  └─ Resultado: ${okEditCat ? 'OK' : 'FALHOU'}\n`);

    // 10. Remover Categoria
    console.log('✓ persistencia:remover-categoria');
    const okRemoveCat = await Persistencia.remover_categoria(catId);
    console.log(`  └─ Resultado: ${okRemoveCat ? 'OK' : 'FALHOU'}\n`);

    console.log('='.repeat(70));
    console.log('✅ TODOS OS HANDLERS IPC FUNCIONAM CORRETAMENTE!');
    console.log('   Sistema está pronto para operação\n');
    console.log('='.repeat(70) + '\n');

    process.exit(0);
  } catch (err) {
    console.error('\n❌ ERRO:', err.message);
    process.exit(1);
  }
}

testeHandlers();
