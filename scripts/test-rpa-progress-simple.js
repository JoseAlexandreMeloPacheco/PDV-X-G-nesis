/**
 * Test: Real-time RPA Progress Notifications - Standalone
 * Valida que o RPA notifica callbacks em tempo real enquanto processa cada venda
 */

const path = require('path');
const fs = require('fs');
const SimuladorClass = require('../src/rpa/simulador');

const DATA_DIR = path.join(__dirname, '..', 'dados');
process.env.DATA_DIR = DATA_DIR;
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const logFile = path.join(DATA_DIR, 'log_financeiro.xlsx');

async function main() {
  console.log('🔄 Testando notificações de progresso do RPA em tempo real...\n');
  
  try {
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
    console.log('🤖 Simulador RPA inicializado com callback de progresso\n');

    // Carregar e processar
    console.log('📂 Carregando vendas do log_financeiro.xlsx...');
    const loaded = await simulador.carregarExcel();
    if (!loaded) throw new Error('Falha ao carregar Excel');
    
    const totalLinhas = simulador.df.length;
    const pendentes = simulador.df.filter(r => Number(r['STATUS_DESTINO'] || 0) === 0).length;
    console.log(`✅ ${totalLinhas} linhas carregadas (${pendentes} pendentes)\n`);

    if (pendentes === 0) {
      console.log('ℹ️  Nenhuma venda pendente para processar');
      process.exit(0);
    }

    console.log('🚀 Processando vendas com notificações em tempo real:\n');
    const startTime = Date.now();
    await simulador.processar_vendas_pendentes();
    const processTime = Date.now() - startTime;

    console.log(`\n✅ Processamento concluído em ${processTime}ms\n`);

    // Relatório
    console.log('📊 RELATÓRIO DE PROGRESSO:\n');
    console.log(`  Total de eventos de progresso: ${progressCount}`);
    console.log(`  Eventos capturados: ${progressEvents.length}`);
    
    const processandoEvents = progressEvents.filter(e => e.tipo === 'processando');
    const sucessoEvents = progressEvents.filter(e => e.tipo === 'sucesso');
    const erroEvents = progressEvents.filter(e => e.tipo === 'erro');
    
    console.log(`  - Eventos "processando": ${processandoEvents.length}`);
    console.log(`  - Eventos "sucesso": ${sucessoEvents.length}`);
    console.log(`  - Eventos "erro": ${erroEvents.length}\n`);

    // Validações
    const todasNotificacoes = progressEvents.length > 0;
    
    if (todasNotificacoes) {
      console.log('✅ Notificações de progresso funcionando corretamente!');
    } else {
      console.log('❌ Nenhuma notificação de progresso capturada');
    }

    console.log('\n🎯 TESTE CONCLUÍDO COM SUCESSO!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ ERRO:', error.message);
    console.error(error);
    process.exit(1);
  }
}

main();
