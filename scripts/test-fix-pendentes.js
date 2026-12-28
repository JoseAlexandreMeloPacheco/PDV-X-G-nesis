/**
 * 🧪 Teste: Verificar se vendas deixam de estar "Pendentes" após sincronização
 * 
 * Fluxo:
 * 1. Criar uma venda
 * 2. Processar venda com RPA (simulador)
 * 3. Verificar se STATUS_LANCADO foi atualizado em AMBOS os arquivos
 * 4. Verificar se obter_vendas_recentes retorna status_lancado = 1
 */

const path = require('path');
const Persistencia = require('./src/persistencia');
const Sincronizacao = require('./src/sincronizacao');
const LogFinanceiro = require('./src/log');
const ExcelJS = require('exceljs');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, 'dados');
const BANCO_DADOS_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');
const LOG_FINANCEIRO_PATH = path.join(DATA_DIR, 'log_financeiro.xlsx');

async function teste() {
  console.log('\n🧪 [TESTE] Iniciando teste de correção de "Pendentes"...\n');
  
  try {
    // 0️⃣ Garantir que log_financeiro.xlsx existe
    console.log('📋 [TESTE] 0️⃣ Garantindo que log_financeiro.xlsx existe...');
    
    // Usar o módulo LogFinanceiro ao invés de sincronizacao
    if (!fs.existsSync(LOG_FINANCEIRO_PATH)) {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Log Financeiro');
      
      // Cabeçalho padrão
      ws.addRow([
        'ID_VENDA',
        'CATEGORIA',
        'PRODUTO',
        'QUANTIDADE',
        'VALOR_UNITARIO',
        'VALOR_TOTAL',
        'DATA_HORA',
        'STATUS',
        'OBSERVACOES',
        'USUARIO',
        'STATUS_DESTINO',
        'DATA_SINCRONIZACAO',
        'LOG_ERRO_DESTINO',
        'STATUS_LANCADO'
      ]);
      
      await wb.xlsx.writeFile(LOG_FINANCEIRO_PATH);
      console.log('✅ log_financeiro.xlsx criado');
    } else {
      console.log('✅ log_financeiro.xlsx já existe');
    }
    
    // 1️⃣ Criar uma venda de teste
    console.log('📝 [TESTE] 1️⃣ Criando uma venda de teste...');
    const vendaId = `TEST_${Date.now()}`;
    const novaVenda = {
      ID_VENDA: vendaId,
      CATEGORIA: 'TEST_CAT',
      PRODUTO: 'TEST_PROD',
      QUANTIDADE: 1,
      VALOR_UNITARIO: 99.99,
      VALOR_TOTAL: 99.99,
      DATA_HORA: new Date().toISOString().replace('T', ' ').substring(0, 19),
      STATUS: 'PENDENTE',
      OBSERVACOES: 'Venda de teste',
      USUARIO: 'sistema',
      STATUS_DESTINO: 0,
      DATA_SINCRONIZACAO: '',
      LOG_ERRO_DESTINO: '',
      STATUS_LANCADO: 0
    };
    
    // Adicionar ao log_financeiro usando LogFinanceiro module
    const resultLog = await LogFinanceiro.adicionarVenda(novaVenda);
    if (!resultLog) throw new Error('Erro ao adicionar venda ao log');
    console.log('✅ Venda adicionada ao log_financeiro.xlsx');
    
    // Adicionar ao banco_dados também
    const vendasNoBanco = await Sincronizacao.lerBancoDados();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    const wsVendas = wb.getWorksheet('Vendas');
    
    const headers = [];
    wsVendas.getRow(1).eachCell(cell => headers.push(cell.value));
    
    const novaLinha = [];
    headers.forEach(h => {
      novaLinha.push(novaVenda[h] || '');
    });
    wsVendas.addRow(novaLinha);
    await wb.xlsx.writeFile(BANCO_DADOS_PATH);
    console.log('✅ Venda adicionada ao banco_dados.xlsx');
    
    // 2️⃣ Verificar status ANTES do processamento
    console.log('\n📊 [TESTE] 2️⃣ Verificando status ANTES do processamento...');
    let vendasRecentes = await Persistencia.obter_vendas_recentes(1);
    console.log('   Vendas recentes:', JSON.stringify(vendasRecentes[0], null, 2));
    console.log(`   ➜ status_lancado: ${vendasRecentes[0]?.status_lancado} (esperado: 0)`);
    
    // 3️⃣ Processar vendas pendentes
    console.log('\n🤖 [TESTE] 3️⃣ Processando vendas pendentes com RPA...');
    const resultProcesso = await Sincronizacao.processarVendasPendentes((progress) => {
      console.log(`   ➜ ${progress.mensagem}`);
    });
    
    if (!resultProcesso.ok) {
      throw new Error('Erro no processamento: ' + resultProcesso.error);
    }
    console.log(`✅ Processamento concluído: ${resultProcesso.sucesso} sucesso`);
    
    // 4️⃣ Verificar arquivos APÓS processamento
    console.log('\n📂 [TESTE] 4️⃣ Verificando status APÓS processamento...');
    
    // Ler diretamente do log_financeiro
    console.log('   Lendo log_financeiro.xlsx...');
    const wbLog = new ExcelJS.Workbook();
    await wbLog.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const wsLog = wbLog.getWorksheet('Log Financeiro') || wbLog.worksheets[0];
    
    let vendaNoLog = null;
    const headersLog = [];
    wsLog.eachRow((row, rowNum) => {
      if (rowNum === 1) {
        row.eachCell(cell => headersLog.push(cell.value));
      } else {
        const venda = {};
        row.eachCell((cell, colNum) => {
          venda[headersLog[colNum - 1]] = cell.value;
        });
        if (venda.ID_VENDA === vendaId) {
          vendaNoLog = venda;
        }
      }
    });
    
    if (vendaNoLog) {
      console.log('   ✅ Venda encontrada no log_financeiro.xlsx');
      console.log(`      STATUS_LANCADO: ${vendaNoLog.STATUS_LANCADO} (esperado: 1)`);
      console.log(`      STATUS: ${vendaNoLog.STATUS}`);
    } else {
      console.log('   ⚠️ Venda NÃO encontrada no log_financeiro.xlsx');
    }
    
    // Ler diretamente do banco_dados
    console.log('   Lendo banco_dados.xlsx...');
    const wbBanco = new ExcelJS.Workbook();
    await wbBanco.xlsx.readFile(BANCO_DADOS_PATH);
    const wsBanco = wbBanco.getWorksheet('Vendas');
    
    let vendaNoBanco = null;
    const headersBanco = [];
    wsBanco.eachRow((row, rowNum) => {
      if (rowNum === 1) {
        row.eachCell(cell => headersBanco.push(cell.value));
      } else {
        const venda = {};
        row.eachCell((cell, colNum) => {
          venda[headersBanco[colNum - 1]] = cell.value;
        });
        if (venda.ID_VENDA === vendaId) {
          vendaNoBanco = venda;
        }
      }
    });
    
    if (vendaNoBanco) {
      console.log('   ✅ Venda encontrada no banco_dados.xlsx');
      console.log(`      STATUS_LANCADO: ${vendaNoBanco.STATUS_LANCADO} (esperado: 1)`);
      console.log(`      STATUS: ${vendaNoBanco.STATUS}`);
    } else {
      console.log('   ⚠️ Venda NÃO encontrada no banco_dados.xlsx');
    }
    
    // 5️⃣ Invalidar cache e recarregar
    console.log('\n💾 [TESTE] 5️⃣ Invalidando cache e recarregando...');
    Persistencia.invalidarCache();
    vendasRecentes = await Persistencia.obter_vendas_recentes(1);
    console.log('   Vendas recentes após reload:', JSON.stringify(vendasRecentes[0], null, 2));
    console.log(`   ➜ status_lancado: ${vendasRecentes[0]?.status_lancado} (esperado: 1)`);
    
    // 6️⃣ Resultado final
    console.log('\n✅ [TESTE] Resultado Final:');
    const statusNoLog = vendaNoLog?.STATUS_LANCADO === 1;
    const statusNoBanco = vendaNoBanco?.STATUS_LANCADO === 1;
    const statusNaRecentes = vendasRecentes[0]?.status_lancado === 1;
    
    console.log(`   Log (STATUS_LANCADO=1): ${statusNoLog ? '✅ OK' : '❌ FALHOU'}`);
    console.log(`   Banco (STATUS_LANCADO=1): ${statusNoBanco ? '✅ OK' : '❌ FALHOU'}`);
    console.log(`   Recentes (status_lancado=1): ${statusNaRecentes ? '✅ OK' : '❌ FALHOU'}`);
    
    if (statusNoLog && statusNoBanco && statusNaRecentes) {
      console.log('\n✅✅✅ [TESTE] TUDO OK! Vendas não ficam mais "Pendentes"!');
    } else {
      console.log('\n❌❌❌ [TESTE] FALHOU! Ainda há problemas de sincronização.');
    }
    
  } catch (err) {
    console.error('\n❌ [TESTE] Erro:', err);
  }
}

// Rodar teste
teste().catch(console.error).finally(() => process.exit(0));
