/**
 * Script para limpar o banco de dados modular
 * Remove o arquivo banco_dados.xlsx e recria com estrutura vazia
 */

const persistencia = require('../src/persistencia');
const path = require('path');
const fs = require('fs');

async function limparBancoDados() {
  console.log('\n🧹 LIMPANDO BANCO DE DADOS MODULAR...\n');

  try {
    const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'dados');
    const bancoDadosPath = path.join(dataDir, 'banco_dados.xlsx');

    // 1. Verificar se arquivo existe
    if (fs.existsSync(bancoDadosPath)) {
      console.log(`📁 Arquivo encontrado: ${bancoDadosPath}`);

      // Mostrar estatísticas antes de limpar
      try {
        const stats = fs.statSync(bancoDadosPath);
        console.log(`📊 Tamanho atual: ${(stats.size / 1024).toFixed(2)} KB`);
        console.log(`📅 Última modificação: ${stats.mtime.toLocaleString()}`);
      } catch (e) {
        console.log('⚠️  Não foi possível obter estatísticas do arquivo');
      }

      // 2. Deletar arquivo existente
      fs.unlinkSync(bancoDadosPath);
      console.log('✅ Arquivo banco_dados.xlsx removido');
    } else {
      console.log('ℹ️  Arquivo banco_dados.xlsx não encontrado (já limpo)');
    }

    // 3. Aguardar inicialização para recriar
    console.log('\n🔄 Recriando estrutura do banco de dados...');
    await persistencia.ready;

    console.log('✅ Banco de dados recriado com sucesso!');
    console.log('📦 Estrutura criada:');
    console.log('   - Aba Produtos: Catálogo padrão carregado');
    console.log('   - Aba Vendas: Vazia');
    console.log('   - Aba Historico: Vazia');

    // 4. Verificar estrutura recriada
    console.log('\n🔍 Verificando estrutura recriada...');

    const categorias = await persistencia.listar_categorias();
    const produtos = await persistencia.listar_produtos();
    const vendas = await persistencia.obter_vendas_recentes(1);
    const historico = await persistencia.obterHistorico(1);

    console.log(`✅ Categorias: ${categorias.length}`);
    console.log(`✅ Produtos: ${produtos.length}`);
    console.log(`✅ Vendas ativas: ${vendas.length}`);
    console.log(`✅ Registros no histórico: ${historico.length}`);

    // 5. Verificar arquivo recriado
    if (fs.existsSync(bancoDadosPath)) {
      const newStats = fs.statSync(bancoDadosPath);
      console.log(`📊 Novo tamanho: ${(newStats.size / 1024).toFixed(2)} KB`);
      console.log(`📅 Criado em: ${newStats.birthtime.toLocaleString()}`);
    }

    console.log('\n========================================');
    console.log('🎉 BANCO DE DADOS LIMPO COM SUCESSO!');
    console.log('========================================\n');

    console.log('💡 O que foi feito:');
    console.log('   ✅ Arquivo banco_dados.xlsx removido');
    console.log('   ✅ Estrutura recriada com 3 abas');
    console.log('   ✅ Catálogo padrão restaurado');
    console.log('   ✅ Vendas e histórico zerados\n');

  } catch (err) {
    console.error('\n❌ ERRO AO LIMPAR BANCO DE DADOS:', err);
    process.exit(1);
  }
}

// Executar limpeza
limparBancoDados()
  .then(() => {
    console.log('Limpeza concluída');
    process.exit(0);
  })
  .catch(err => {
    console.error('Erro fatal:', err);
    process.exit(1);
  });
