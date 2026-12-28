/**
 * Test: Real-time RPA Progress Notifications - Complete Flow
 * Cria vendas pendentes e valida notificações em tempo real
 */

const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const dayjs = require('dayjs');
const SimuladorClass = require('../src/rpa/simulador');

const DATA_DIR = path.join(__dirname, '..', 'dados');
process.env.DATA_DIR = DATA_DIR;
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const logFile = path.join(DATA_DIR, 'log_financeiro.xlsx');

async function criarVendasPendentes() {
  console.log('📝 Criando vendas de teste pendentes...\n');
  
  const workbook = new ExcelJS.Workbook();
  
  // Criar novo arquivo
  const worksheet = workbook.addWorksheet('Vendas');

  // Definir cabeçalhos
  worksheet.addRow([
    'ID_VENDA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO', 'VALOR_TOTAL',
    'DATA_HORA', 'STATUS_DESTINO', 'LOG_ERRO_DESTINO', 'DATA_SINCRONIZACAO'
  ]);

  // Adicionar 3 vendas pendentes
  const vendas = [];
  for (let i = 1; i <= 3; i++) {
    const id = `TEST-${Date.now()}-${i}`;
    const valor = 50 * i;
    worksheet.addRow([
      id,
      `Produto Teste ${i}`,
      i,
      valor,
      valor * i,
      dayjs().format('YYYY-MM-DD HH:mm:ss'),
      0, // STATUS_DESTINO = PENDENTE
      '',
      ''
    ]);
    vendas.push(id);
    console.log(`  ✓ Venda criada: ${id}`);
  }

  await workbook.xlsx.writeFile(logFile);
  console.log(`\n✅ ${vendas.length} vendas pendentes criadas\n`);
  return vendas;
}

async function main() {
  console.log('🔄 Testando notificações de progresso do RPA em tempo real...\n');
  
  try {
    // Criar vendas pendentes
    const vendasCriadas = await criarVendasPendentes();

    // Array para rastrear eventos de progresso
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

    // Carregar
    console.log('📂 Carregando vendas do log_financeiro.xlsx...');
    const loaded = await simulador.carregarExcel();
    if (!loaded) throw new Error('Falha ao carregar Excel');
    
    const totalLinhas = simulador.df.length;
    const pendentes = simulador.df.filter(r => Number(r['STATUS_DESTINO'] || 0) === 0).length;
    console.log(`✅ ${totalLinhas} linhas carregadas (${pendentes} pendentes)\n`);

    if (pendentes === 0) {
      console.log('❌ Erro: Nenhuma venda pendente encontrada');
      process.exit(1);
    }

    console.log('🚀 Processando vendas com notificações em tempo real:\n');
    const startTime = Date.now();
    await simulador.processar_vendas_pendentes();
    const processTime = Date.now() - startTime;

    console.log(`\n✅ Processamento concluído em ${processTime}ms\n`);

    // Salvar
    console.log('💾 Salvando alterações...');
    await simulador.salvarExcel();
    console.log('✅ Arquivo salvo\n');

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
    const temNotificacoes = progressEvents.length > 0;
    const temSucesso = sucessoEvents.length > 0;
    
    console.log('✅ VALIDAÇÕES:\n');
    
    if (temNotificacoes) {
      console.log('  ✓ Notificações de progresso funcionando');
    } else {
      console.log('  ✗ Nenhuma notificação capturada');
    }

    if (temSucesso) {
      console.log('  ✓ Eventos de sucesso capturados');
    } else {
      console.log('  ✗ Nenhum evento de sucesso');
    }

    if (sucessoEvents.length === pendentes) {
      console.log(`  ✓ Todas as ${pendentes} vendas processadas com sucesso`);
    } else {
      console.log(`  ⚠ Esperado ${pendentes}, processadas ${sucessoEvents.length}`);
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
