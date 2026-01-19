/**
 * Script para limpar arquivos antigos do banco de dados
 * Remove arquivos Excel antigos que podem causar conflitos
 */

const path = require('path');
const fs = require('fs');

function limparArquivosAntigos() {
  console.log('\n🧹 LIMPANDO ARQUIVOS ANTIGOS DO BANCO DE DADOS...\n');

  const dataDir = process.env.DATA_DIR || path.join(__dirname, '..', 'dados');

  // Arquivos antigos a serem removidos
  const arquivosAntigos = [
    'log_financeiro.xlsx',
    'catalogo.xlsx',
    'console.log'
  ];

  let removidos = 0;
  let erros = 0;

  arquivosAntigos.forEach(arquivo => {
    const caminhoCompleto = path.join(dataDir, arquivo);

    try {
      if (fs.existsSync(caminhoCompleto)) {
        const stats = fs.statSync(caminhoCompleto);
        console.log(`📁 Removendo: ${arquivo} (${(stats.size / 1024).toFixed(2)} KB)`);

        fs.unlinkSync(caminhoCompleto);
        console.log(`✅ ${arquivo} removido`);
        removidos++;
      } else {
        console.log(`ℹ️  ${arquivo} não encontrado`);
      }
    } catch (err) {
      console.log(`❌ Erro ao remover ${arquivo}: ${err.message}`);
      erros++;
    }
  });

  console.log('\n========================================');
  console.log('📊 RESUMO DA LIMPEZA');
  console.log('========================================');
  console.log(`✅ Arquivos removidos: ${removidos}`);
  console.log(`❌ Erros: ${erros}`);

  if (removidos > 0) {
    console.log('\n💡 Arquivos antigos removidos para evitar conflitos');
    console.log('   com o novo sistema modular de banco de dados');
  }

  console.log('\n🎉 LIMPEZA CONCLUÍDA!\n');
}

// Executar limpeza
limparArquivosAntigos();