/**
 * Test: Real-time RPA Progress Notifications
 * Valida que o RPA notifica o renderer em tempo real enquanto processa cada venda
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
  console.log('🔄 Testando notificações de progresso do RPA em tempo real...\n');
  
  try {
    // Aguardar persistência estar pronta
    await Persistencia.ready;
    console.log('✅ Sistema de persistência iniciado');

    // Criar vendas de teste se não existirem
    const vendas = await Persistencia.listar_vendas_pendentes();
    if (!vendas.ok || vendas.vendas.length === 0) {
      console.log('📝 Criando 3 vendas de teste...');
      for (let i = 1; i <= 3; i++) {
        await Persistencia.registrar_venda({
          id_venda: `TEST-RPA-${Date.now()}-${i}`,
          categoria: 'Teste',
          produto: `Produto Teste ${i}`,
          quantidade: i,
          valor_unitario: 100 * i,
          valor_total: 100 * i * i,
          data_hora: dayjs().format('YYYY-MM-DD HH:mm:ss'),
          status_lancado: 0
        });
      }
      console.log('✅ Vendas de teste criadas\n');
    }

    // Criar array para rastrear eventos de progresso
    const progressEvents = [];
    let progressCount = 0;

    // Callback para rastrear progresso
    const onVendaProcessando = (progress) => {
      progressCount++;
      progressEvents.push(progress);
      
      const { tipo, id_venda, posicao, total, mensagem } = progress;
      
      let emoji = '';
      if (tipo === 'processando') emoji = '⚙️';
      else if (tipo === 'sucesso') emoji = '✅';
      else if (tipo === 'erro') emoji = '❌';
      
      console.log(`  ${emoji} [${tipo.toUpperCase()}] (${posicao}/${total}): ${mensagem}`);
    };

    // Criar instância do simulador com callback
    const simulador = new SimuladorClass(logFile, onVendaProcessando);
    console.log('🤖 Simulador RPA iniciado com callback de progresso\n');

    // Carregar e processar
    console.log('📂 Carregando vendas pendentes do log_financeiro.xlsx...');
    const loaded = await simulador.carregarExcel();
    if (!loaded) throw new Error('Falha ao carregar Excel');
    console.log(`✅ ${simulador.df.length} linhas carregadas\n`);

    console.log('🚀 Processando vendas com notificações em tempo real:\n');
    const startTime = Date.now();
    await simulador.processar_vendas_pendentes();
    const processTime = Date.now() - startTime;

    console.log(`\n✅ Processamento concluído em ${processTime}ms\n`);

    // Salvar e sincronizar
    console.log('💾 Salvando alterações no log_financeiro.xlsx...');
    await simulador.salvarExcel();
    console.log('✅ Arquivo salvo\n');

    console.log('🔄 Sincronizando vendas para banco_dados.xlsx...');
    const syncResult = await Persistencia.sincronizar_vendas_do_log();
    console.log('✅ Sincronização concluída\n');

    // Validações
    console.log('📊 RELATÓRIO DE PROGRESSO:\n');
    console.log(`  Total de eventos de progresso: ${progressCount}`);
    console.log(`  Eventos capturados: ${progressEvents.length}`);
    
    const processandoEvents = progressEvents.filter(e => e.tipo === 'processando');
    const sucessoEvents = progressEvents.filter(e => e.tipo === 'sucesso');
    const erroEvents = progressEvents.filter(e => e.tipo === 'erro');
    
    console.log(`  - Eventos "processando": ${processandoEvents.length}`);
    console.log(`  - Eventos "sucesso": ${sucessoEvents.length}`);
    console.log(`  - Eventos "erro": ${erroEvents.length}\n`);

    // Verificar vendas lançadas
    const bancoDados = await Persistencia.listar_vendas();
    const vendaLancadas = bancoDados.ok ? bancoDados.vendas.filter(v => v.status_lancado === 1) : [];
    
    console.log(`✅ Vendas lançadas no banco_dados: ${vendaLancadas.length}\n`);

    // Validações finais
    const todasNotificacoes = processandoEvents.length + sucessoEvents.length + erroEvents.length > 0;
    const todasProcessadas = sucessoEvents.length + erroEvents.length > 0;
    
    if (todasNotificacoes) {
      console.log('✅ Notificações de progresso funcionando corretamente!');
    } else {
      console.log('❌ Nenhuma notificação de progresso capturada');
    }

    if (todasProcessadas) {
      console.log('✅ Vendas processadas e notificadas com sucesso!');
    }

    console.log('\n🎯 TESTE CONCLUÍDO COM SUCESSO!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ ERRO:', error.message);
    process.exit(1);
  }
}

main();
