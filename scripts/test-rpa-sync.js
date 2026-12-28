/**
 * Script de teste para verificar se o RPA atualiza corretamente o status das vendas
 * e se a UI reflete as mudanças em tempo real
 */

const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const Persistencia = require('./src/persistencia');
const SimuladorClass = require('./src/rpa/simulador');
const dayjs = require('dayjs');

// Definir DATA_DIR
const DATA_DIR = path.join(__dirname, 'dados');
process.env.DATA_DIR = DATA_DIR;

async function testRPASync() {
  console.log('🧪 Teste de Sincronização RPA com Banco de Dados');
  console.log('=' .repeat(60));

  try {
    // Garantir que o diretório existe
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      console.log(`📁 Diretório criado: ${DATA_DIR}`);
    }

    // Aguardar persistência estar pronta
    await Persistencia.ready;
    console.log('✅ Persistência inicializada\n');

    // 1. Criar uma venda de teste
    console.log('1️⃣  Criando venda de teste...');
    let vendaId = `TEST-${Date.now()}`;
    const vendaTeste = {
      id_produto: 'art004', // Livro
      id_categoria: 'artigos_religiosos',
      quantidade: 1,
      valor_unitario: 35.00,
      usuario: 'teste'
    };

    const insertResult = await Persistencia.registrar_venda(vendaTeste);
    console.log('   Resultado insert:', insertResult);
    
    // Extrair o ID da venda inserida
    vendaId = insertResult && insertResult.id_venda ? insertResult.id_venda : vendaId;
    console.log(`   ✓ Venda criada com ID: ${vendaId}`);
    const vendasAntesRPA = await Persistencia.obter_vendas_recentes(20);
    console.log(`   ✓ Vendas no banco antes do RPA: ${vendasAntesRPA.length}`);
    const vendaNoBanco = vendasAntesRPA.find(v => v.id_venda === vendaId);
    if (vendaNoBanco) {
      console.log(`   Status da venda no banco (antes RPA): status_lancado = ${vendaNoBanco.status_lancado} (esperado: 0)`);
    }

    // 2. Execu tar RPA para processar a venda
    console.log('\n2️⃣  Executando RPA para processar vendas pendentes...');
    const logFinanceiroPath = path.join(DATA_DIR, 'log_financeiro.xlsx');
    
    // Se o arquivo não existe, criar um para teste
    if (!fs.existsSync(logFinanceiroPath)) {
      console.log('   Criando log_financeiro.xlsx de teste...');
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Log Financeiro');
      ws.addRow([
        'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
        'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
        'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO'
      ]);
      // Adicionar linha de teste
      ws.addRow([
        vendaId,
        'artigos_religiosos',
        'art004',
        1,
        35.00,
        35.00,
        dayjs().format('YYYY-MM-DD HH:mm:ss'),
        'pendente',
        'Venda de teste',
        'teste',
        0,  // STATUS_DESTINO = 0 (pendente)
        null,
        '',
        0   // STATUS_LANCADO = 0 (não lançado)
      ]);
      await wb.xlsx.writeFile(logFinanceiroPath);
      console.log('   ✓ log_financeiro.xlsx criado');
    }

    const simulador = new SimuladorClass(logFinanceiroPath);
    const loaded = await simulador.carregarExcel();
    console.log(`   ${loaded ? '✓' : '✗'} Arquivo carregado`);

    await simulador.processar_vendas_pendentes();
    await simulador.salvarExcel();
    const relatorio = simulador.obter_relatorio();
    console.log(`   ✓ RPA processou: ${relatorio.estatisticas.sucessos} sucessos, ${relatorio.estatisticas.erros} erros`);

    // 3. Sincronizar com banco_dados
    console.log('\n3️⃣  Sincronizando com banco_dados.xlsx...');
    const syncResult = await Persistencia.sincronizar_vendas_do_log();
    console.log(`   Resultado sync: ${syncResult.ok ? '✓' : '✗'} - ${syncResult.imported || syncResult.error}`);

    // 4. Verificar se o status foi atualizado
    console.log('\n4️⃣  Verificando atualização no banco_dados.xlsx...');
    const vendasAposRPA = await Persistencia.obter_vendas_recentes(20);
    console.log(`   Total de vendas: ${vendasAposRPA.length}`);
    
    const vendaAposRPA = vendasAposRPA.find(v => v.id_venda === vendaId);
    if (vendaAposRPA) {
      console.log(`   ✓ Venda encontrada! status_lancado = ${vendaAposRPA.status_lancado}`);
      if (vendaAposRPA.status_lancado === 1) {
        console.log('   ✅ SUCESSO! Venda foi marcada como Lançado');
      } else {
        console.log('   ❌ ERRO! Venda continua como Pendente');
      }
    } else {
      console.log('   ⚠️  Venda não encontrada no banco após RPA');
    }

    // 5. Ler diretamente do arquivo para debug
    console.log('\n5️⃣  Debug - Lendo banco_dados.xlsx diretamente...');
    const bancoDadosPath = path.join(DATA_DIR, 'banco_dados.xlsx');
    if (fs.existsSync(bancoDadosPath)) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(bancoDadosPath);
      const ws = wb.getWorksheet('Vendas');
      
      let found = false;
      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // skip header
        const id = row.getCell(1).value;
        if (id === vendaId) {
          console.log(`   Encontrado na linha ${rowNumber}:`);
          console.log(`     ID: ${row.getCell(1).value}`);
          console.log(`     STATUS: ${row.getCell(8).value}`);
          console.log(`     STATUS_LANCADO: ${row.getCell(14).value}`);
          found = true;
        }
      });
      if (!found) {
        console.log('   ⚠️  Venda não encontrada no arquivo');
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ Teste concluído!');

  } catch (err) {
    console.error('❌ Erro durante teste:', err);
  }
}

testRPASync();
