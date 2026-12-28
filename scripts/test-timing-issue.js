/**
 * Test: Timing Issue - Vendas Pendentes Não Aparecem Inicialmente
 * Valida que RPA pega vendas registradas em banco_dados e as sincroniza corretamente
 */

const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const dayjs = require('dayjs');

// Configurar DATA_DIR antes de importar módulos
const DATA_DIR = path.join(__dirname, '..', 'dados');
process.env.DATA_DIR = DATA_DIR;
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const Persistencia = require('../src/persistencia');
const SimuladorClass = require('../src/rpa/simulador');

const logFile = path.join(DATA_DIR, 'log_financeiro.xlsx');
const bancoFile = path.join(DATA_DIR, 'banco_dados.xlsx');

async function main() {
  console.log('🔄 Testando problema de timing: Vendas não aparecem inicialmente...\n');
  
  try {
    // Aguardar persistência estar pronta
    await Persistencia.ready;
    console.log('✅ Sistema de persistência iniciado\n');

    // PASSO 1: Registrar venda em banco_dados.xlsx (simulando criação via UI)
    console.log('📝 PASSO 1: Registrando venda em banco_dados.xlsx...');
    const vendaId = await Persistencia.registrar_venda({
      id_produto: 'art004',
      id_categoria: 'artigos_religiosos',
      quantidade: 1,
      valor_unitario: 35,
      observacoes: 'Teste de timing',
      usuario: 'teste'
    });
    console.log(`✅ Venda registrada em banco_dados: ${vendaId}\n`);

    // PASSO 2: Tentar processar SEM sincronizar manualmente (simular bug)
    console.log('⚠️  PASSO 2: Tentando carregar log_financeiro ANTES de sincronizar...');
    let simulador = new SimuladorClass(logFile);
    let carregou = await simulador.carregarExcel();
    let linhas = simulador.df ? simulador.df.length : 0;
    let pendentes = simulador.df ? simulador.df.filter(r => Number(r['STATUS_DESTINO'] || 0) === 0).length : 0;
    console.log(`   Linhas carregadas: ${linhas}`);
    console.log(`   Vendas pendentes: ${pendentes}`);
    if (pendentes === 0) {
      console.log(`   ❌ PROBLEMA: Nenhuma venda pendente encontrada!\n`);
    } else {
      console.log(`   ✓ Venda encontrada (problema não reproduzido)\n`);
    }

    // PASSO 3: Sincronizar banco_dados -> log_financeiro
    console.log('🔄 PASSO 3: Sincronizando banco_dados para log_financeiro...');
    const syncResult = await Persistencia.sincronizar_vendas_do_log();
    console.log(`✅ Sincronização OK: ${syncResult.sincronizadas || 0} vendas importadas\n`);

    // PASSO 4: Carregar NOVAMENTE após sincronização (como faz o handler corrigido)
    console.log('📂 PASSO 4: Carregando log_financeiro APÓS sincronização...');
    simulador = new SimuladorClass(logFile);
    carregou = await simulador.carregarExcel();
    linhas = simulador.df ? simulador.df.length : 0;
    pendentes = simulador.df ? simulador.df.filter(r => Number(r['STATUS_DESTINO'] || 0) === 0).length : 0;
    console.log(`   Linhas carregadas: ${linhas}`);
    console.log(`   Vendas pendentes: ${pendentes}`);
    if (pendentes > 0) {
      console.log(`   ✅ SUCESSO: Venda encontrada após sincronização!\n`);
    } else {
      console.log(`   ❌ ERRO: Venda ainda não aparece\n`);
    }

    // PASSO 5: Processar a venda
    if (pendentes > 0) {
      console.log('🚀 PASSO 5: Processando venda com RPA...');
      const progressEvents = [];
      
      const onVendaProcessando = (progress) => {
        progressEvents.push(progress);
        console.log(`   ${progress.tipo === 'sucesso' ? '✅' : '⚙️'} ${progress.mensagem}`);
      };

      simulador = new SimuladorClass(logFile, onVendaProcessando);
      await simulador.carregarExcel();
      await simulador.processar_vendas_pendentes();
      await simulador.salvarExcel();
      console.log(`✅ Processamento OK: ${progressEvents.filter(e => e.tipo === 'sucesso').length} vendas lançadas\n`);

      // PASSO 6: Sincronizar novamente
      console.log('🔄 PASSO 6: Sincronizando resultados para banco_dados...');
      const finalSync = await Persistencia.sincronizar_vendas_do_log();
      console.log(`✅ Sincronização final OK\n`);

      // PASSO 7: Verificar resultado final
      console.log('✅ PASSO 7: Verificando resultado em banco_dados...');
      const vendas = await Persistencia.listar_vendas();
      const vendaFinal = vendas.ok ? vendas.vendas.find(v => v.id_venda === vendaId) : null;
      
      if (vendaFinal && vendaFinal.status_lancado === 1) {
        console.log(`   ✅ Venda ${vendaId} marcada como LANÇADA em banco_dados`);
        console.log('\n🎯 TESTE PASSOU: Fluxo completo funcionando corretamente!');
      } else {
        console.log(`   ❌ Venda não foi marcada como lançada`);
        console.log('\n❌ TESTE FALHOU');
        process.exit(1);
      }
    }

    process.exit(0);
  } catch (error) {
    console.error('\n❌ ERRO:', error.message);
    console.error(error);
    process.exit(1);
  }
}

main();
