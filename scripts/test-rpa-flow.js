/**
 * Teste mais realista: simula o fluxo de criar uma venda, deixar pendente,
 * depois executar RPA e verificar se a UI mostra como "Lançado"
 */

const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const Persistencia = require('./src/persistencia');
const SimuladorClass = require('./src/rpa/simulador');
const dayjs = require('dayjs');

const DATA_DIR = path.join(__dirname, 'dados');
process.env.DATA_DIR = DATA_DIR;

async function testFullFlow() {
  console.log('🧪 TESTE COMPLETO: Venda Pendente → RPA → Status Lançado');
  console.log('=' .repeat(70));

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    await Persistencia.ready;
    console.log('✅ Persistência inicializada\n');

    // 1. CRIAR VENDA E DEIXAR PENDENTE NO LOG_FINANCEIRO
    console.log('1️⃣  Adicionando venda diretamente no log_financeiro.xlsx com STATUS_DESTINO=0 (pendente)...');
    const logFinanceiroPath = path.join(DATA_DIR, 'log_financeiro.xlsx');
    const vendaTestId = `REAL-TEST-${Date.now()}`;
    const dataVenda = dayjs().format('YYYY-MM-DD HH:mm:ss');

    // Garantir que o log_financeiro existe
    let wbLog = new ExcelJS.Workbook();
    if (fs.existsSync(logFinanceiroPath)) {
      await wbLog.xlsx.readFile(logFinanceiroPath);
    } else {
      const ws = wbLog.addWorksheet('Log Financeiro');
      ws.addRow([
        'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
        'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
        'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO'
      ]);
    }

    const wsLog = wbLog.getWorksheet('Log Financeiro');
    wsLog.addRow([
      vendaTestId,                    // ID_VENDA
      'artigos_religiosos',           // CATEGORIA
      'art004',                       // PRODUTO (Livro)
      1,                              // QUANTIDADE
      35.00,                          // VALOR_UNITARIO
      35.00,                          // VALOR_TOTAL
      dataVenda,                      // DATA_HORA
      'pendente',                     // STATUS
      'Teste de sincronização RPA',   // OBSERVACOES
      'teste',                        // USUARIO
      0,                              // STATUS_DESTINO = 0 (PENDENTE)
      null,                           // DATA_SINCRONIZACAO
      '',                             // LOG_ERRO_DESTINO
      0                               // STATUS_LANCADO = 0 (NÃO LANÇADO)
    ]);

    await wbLog.xlsx.writeFile(logFinanceiroPath);
    console.log(`   ✓ Venda criada: ${vendaTestId}`);
    console.log(`   ✓ Status no log: STATUS_DESTINO=0 (pendente), STATUS_LANCADO=0 (não lançado)\n`);

    // 2. VERIFICAR STATUS ANTES DO RPA
    console.log('2️⃣  Verificando status no banco_dados ANTES do RPA...');
    const vendasAntes = await Persistencia.obter_vendas_recentes(50);
    const vendaAntes = vendasAntes.find(v => v.id_venda === vendaTestId);
    
    if (vendaAntes) {
      console.log(`   Venda encontrada no banco_dados:`);
      console.log(`   - status_lancado: ${vendaAntes.status_lancado} (esperado: 0)`);
      console.log(`   - status: ${vendaAntes.status}`);
    } else {
      console.log(`   ⚠️  Venda NÃO encontrada no banco_dados (será adicionada após RPA)\n`);
    }

    // 3. EXECUTAR RPA
    console.log('\n3️⃣  Executando RPA para processar vendas pendentes...');
    const simulador = new SimuladorClass(logFinanceiroPath);
    const loaded = await simulador.carregarExcel();
    console.log(`   ${loaded ? '✓' : '✗'} Arquivo carregado`);

    await simulador.processar_vendas_pendentes();
    const rel = simulador.obter_relatorio();
    console.log(`   ✓ RPA processou: ${rel.estatisticas.sucessos} sucessos, ${rel.estatisticas.erros} erros`);

    await simulador.salvarExcel();
    console.log(`   ✓ log_financeiro.xlsx atualizado\n`);

    // 4. SINCRONIZAR
    console.log('4️⃣  Sincronizando com banco_dados.xlsx...');
    const syncResult = await Persistencia.sincronizar_vendas_do_log();
    console.log(`   ✓ Resultado: ${syncResult.imported} vendas sincronizadas\n`);

    // 5. VERIFICAR STATUS APÓS RPA
    console.log('5️⃣  Verificando status no banco_dados APÓS o RPA...');
    const vendasDepois = await Persistencia.obter_vendas_recentes(50);
    const vendaDepois = vendasDepois.find(v => v.id_venda === vendaTestId);

    if (vendaDepois) {
      console.log(`   ✓ Venda encontrada no banco_dados (STATUS ATUALIZADO!):`);
      console.log(`   - status_lancado: ${vendaDepois.status_lancado} (esperado: 1 para sucesso ou 0 se falhou)`);
      console.log(`   - status: ${vendaDepois.status}`);

      if (vendaDepois.status_lancado === 1) {
        console.log(`\n✅ SUCESSO! A venda passou de Pendente para Lançado!`);
        console.log(`   Agora a UI mostrará: "✅ Lançado" em vez de "⏳ Pendente"`);
      } else {
        console.log(`\n⚠️  Venda ainda está como não-lançado (pode ter falhado na validação)`);
      }
    } else {
      console.log(`   ❌ ERRO! Venda NÃO foi sincronizada com o banco_dados após RPA`);
    }

    // 6. LER DIRETAMENTE DO ARQUIVO PARA CONFIRMAR
    console.log('\n6️⃣  Debug - Lendo log_financeiro.xlsx para confirmar mudança...');
    const wbLogDebug = new ExcelJS.Workbook();
    await wbLogDebug.xlsx.readFile(logFinanceiroPath);
    const wsLogDebug = wbLogDebug.getWorksheet('Log Financeiro');
    
    wsLogDebug.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const id = row.getCell(1).value;
      if (id === vendaTestId) {
        console.log(`   ID: ${row.getCell(1).value}`);
        console.log(`   STATUS_DESTINO (col 11): ${row.getCell(11).value}`);
        console.log(`   STATUS_LANCADO (col 14): ${row.getCell(14).value}`);
      }
    });

    console.log('\n' + '='.repeat(70));
    console.log('✅ Teste concluído!');
    console.log('\nPRÓXIMO PASSO:');
    console.log('  1. Abra a aplicação');
    console.log('  2. Clique em "Simular RPA"');
    console.log('  3. Verifique se as vendas mudam de "⏳ Pendente" para "✅ Lançado"');

  } catch (err) {
    console.error('❌ Erro:', err);
  }
}

testFullFlow();
