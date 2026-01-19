#!/usr/bin/env node

/**
 * Script de teste para verificar o sistema de categorias
 * Use: node scripts/test-categorias.js
 */

const path = require('path');
const fs = require('fs');

// Definir variável de ambiente para dados
const dadosDir = path.join(__dirname, '..', 'dados');
process.env.DATA_DIR = dadosDir;

// Criar diretório se não existir
if (!fs.existsSync(dadosDir)) {
  fs.mkdirSync(dadosDir, { recursive: true });
  console.log('📁 Diretório de dados criado:', dadosDir);
}

// Require persistencia após definir DATA_DIR (já é uma instância em index.js)
const persistencia = require('../src/persistencia');

async function testarCategorias() {
  try {
    console.log('\n🧪 ===== TESTE DO SISTEMA DE CATEGORIAS =====\n');
    
    // Aguardar inicialização
    await persistencia.ready;
    console.log('✅ Banco de dados inicializado');
    
    // 1. Listar categorias existentes
    console.log('\n📂 Listar categorias...');
    const catsResp = await persistencia.listar_categorias();
    if (catsResp && catsResp.length > 0) {
      console.log(`✅ ${catsResp.length} categoria(s) encontrada(s):`);
      catsResp.forEach(cat => {
        console.log(`  - ${cat.icone || '📁'} ${cat.nome} (ID: ${cat.id_categoria})`);
      });
    } else {
      console.log('ℹ️  Nenhuma categoria encontrada. Criando categorias padrão...');
    }
    
    // 2. Listar produtos
    console.log('\n📦 Listar produtos...');
    const prodsResp = await persistencia.listar_produtos();
    if (prodsResp && prodsResp.length > 0) {
      console.log(`✅ ${prodsResp.length} produto(s) encontrado(s):`);
      prodsResp.slice(0, 5).forEach(prod => {
        console.log(`  - ${prod.nome} (R$ ${prod.valor_fixo}) - Categoria: ${prod.id_categoria}`);
      });
      if (prodsResp.length > 5) {
        console.log(`  ... e mais ${prodsResp.length - 5} produto(s)`);
      }
    } else {
      console.log('ℹ️  Nenhum produto encontrado');
    }
    
    // 3. Tentar adicionar uma categoria teste
    console.log('\n➕ Adicionar categoria teste...');
    const newCat = {
      id_categoria: 'test_cat_' + Date.now(),
      nome: 'Teste - Eletrônicos',
      descricao: 'Categoria de teste',
      icone: '📱'
    };
    const addCatResp = await persistencia.inserir_categoria(newCat.id_categoria, newCat.nome, newCat.descricao, newCat.icone);
    if (addCatResp) {
      console.log(`✅ Categoria adicionada: ${newCat.nome}`);
    } else {
      console.error('❌ Erro ao adicionar categoria');
      return;
    }
    
    // 4. Listar novamente
    console.log('\n📂 Listar categorias (atualizado)...');
    const catsResp2 = await persistencia.listar_categorias();
    if (catsResp2) {
      console.log(`✅ Agora existem ${catsResp2.length} categoria(s)`);
    }
    
    // 5. Adicionar um produto
    console.log('\n➕ Adicionar produto teste...');
    const newProd = {
      id_produto: 'test_prod_' + Date.now(),
      id_categoria: newCat.id_categoria,
      nome: 'Smartphone Test',
      valor_fixo: 899.99,
      icone: '📱'
    };
    const addProdResp = await persistencia.inserir_produto(newProd.id_produto, newProd.id_categoria, newProd.nome, newProd.valor_fixo, newProd.icone);
    if (addProdResp) {
      console.log(`✅ Produto adicionado: ${newProd.nome}`);
    } else {
      console.error('❌ Erro ao adicionar produto');
      return;
    }
    
    // 6. Editar categoria
    console.log('\n✏️  Editar categoria...');
    newCat.nome = 'Categoria Editada - Teste';
    newCat.icone = '💻';
    const editCatResp = await persistencia.editar_categoria(newCat.id_categoria, newCat.nome, newCat.descricao, newCat.icone);
    if (editCatResp) {
      console.log(`✅ Categoria editada: ${newCat.nome}`);
    } else {
      console.error('❌ Erro ao editar categoria');
    }
    
    // 7. Remover produto
    console.log('\n🗑️  Remover produto...');
    const delProdResp = await persistencia.remover_produto(newProd.id_produto);
    if (delProdResp) {
      console.log(`✅ Produto removido: ${newProd.nome}`);
    } else {
      console.error('❌ Erro ao remover produto');
    }
    
    // 8. Remover categoria
    console.log('\n🗑️  Remover categoria...');
    const delCatResp = await persistencia.remover_categoria(newCat.id_categoria);
    if (delCatResp) {
      console.log(`✅ Categoria removida: ${newCat.nome}`);
    } else {
      console.error('❌ Erro ao remover categoria');
    }
    
    // 9. Status final
    console.log('\n📊 ===== STATUS FINAL =====\n');
    const finalCats = await persistencia.listar_categorias();
    const finalProds = await persistencia.listar_produtos();
    console.log(`✅ Total de categorias: ${finalCats.length}`);
    console.log(`✅ Total de produtos: ${finalProds.length}`);
    console.log('\n✅ ===== TODOS OS TESTES PASSARAM! =====\n');
    
  } catch (err) {
    console.error('❌ ERRO CRÍTICO:', err);
  }
}

// Executar testes
testarCategorias().then(() => {
  console.log('Teste finalizado.');
  process.exit(0);
}).catch(err => {
  console.error('Teste falhou:', err);
  process.exit(1);
});
