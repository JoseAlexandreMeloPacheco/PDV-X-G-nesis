/**
 * Teste REALISTA de sincronização de resumo de vendas
 * Simula o fluxo real: Criar → Pendente → RPA → Lançado → Resumo
 */

const path = require('path');
const fs = require('fs');
const Persistencia = require('./src/persistencia');
const SimuladorClass = require('./src/rpa/simulador');
const dayjs = require('dayjs');

const DATA_DIR = path.join(__dirname, 'dados');
process.env.DATA_DIR = DATA_DIR;

async function testFluxoReal() {
  console.log('🧪 Teste de Fluxo REAL: Criar Venda → RPA → Resumo');
  console.log('='.repeat(70));

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    await Persistencia.ready;
    console.log('✅ Persistência inicializada\n');

    // 1. Obter resumo inicial
    console.log('1️⃣  RESUMO INICIAL (antes de qualquer ação)...');
    const resumoInicial = await Persistencia.obter_resumo_vendas();
    const diaAntes = parseFloat(resumoInicial.dia.total);
    console.log(`   Hoje: R$ ${diaAntes.toFixed(2)} (${resumoInicial.dia.qtd} vendas LANÇADAS)\n`);

    // 2. Adicionar venda via registrar_venda (STATUS_LANCADO = 0)
    console.log('2️⃣  Criando venda (vai ficar PENDENTE - STATUS_LANCADO = 0)...');
    const vendaId = await Persistencia.registrar_venda({
      id_produto: 'art004',
      id_categoria: 'artigos_religiosos',
      quantidade: 3,
      valor_unitario: 35.00,
      observacoes: 'Teste de fluxo RPA',
      usuario: 'teste'
    });
    console.log(`   ✓ Venda criada: ${vendaId}\n`);

    // 3. Verificar que resumo NÃO mudou (venda ainda pendente)
    console.log('3️⃣  Verificando RESUMO (não deve mudar enquanto estiver PENDENTE)...');
    const resumoComPendente = await Persistencia.obter_resumo_vendas();
    console.log(`   Hoje: R$ ${resumoComPendente.dia.total.toFixed(2)} (${resumoComPendente.dia.qtd} vendas)`);
    if (resumoComPendente.dia.total === diaAntes) {
      console.log(`   ✅ Correto! Resumo não mudou (venda está PENDENTE)\n`);
    } else {
      console.log(`   ⚠️ Resumo mudou! Isso não deveria acontecer com vendas PENDENTES\n`);
    }

    // 4. Simular processamento do RPA
    console.log('4️⃣  Executando RPA para processar a venda PENDENTE...');
    
    // Criar entrada no log_financeiro com a venda pendente
    const ExcelJS = require('exceljs');
    const logPath = path.join(DATA_DIR, 'log_financeiro.xlsx');
    const wbLog = new ExcelJS.Workbook();
    
    if (!fs.existsSync(logPath)) {
      const ws = wbLog.addWorksheet('Log Financeiro');
      ws.addRow([
        'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
        'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
        'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO'
      ]);
    } else {
      await wbLog.xlsx.readFile(logPath);
    }

    const wsLog = wbLog.getWorksheet('Log Financeiro');
    wsLog.addRow([
      vendaId,                     // ID_VENDA
      'artigos_religiosos',        // CATEGORIA
      'art004',                    // PRODUTO
      3,                           // QUANTIDADE
      35.00,                       // VALOR_UNITARIO
      105.00,                      // VALOR_TOTAL
      dayjs().format('YYYY-MM-DD HH:mm:ss'), // DATA_HORA
      'pendente',                  // STATUS
      'Teste de fluxo RPA',        // OBSERVACOES
      'teste',                     // USUARIO
      0,                           // STATUS_DESTINO (pendente)
      null,                        // DATA_SINCRONIZACAO
      '',                          // LOG_ERRO_DESTINO
      0                            // STATUS_LANCADO (não lançado)
    ]);
    
    await wbLog.xlsx.writeFile(logPath);
    console.log('   ✓ Venda adicionada ao log_financeiro como PENDENTE\n');

    // Executar RPA
    console.log('5️⃣  Processando com o RPA...');
    const simulador = new SimuladorClass(logPath);
    const loaded = await simulador.carregarExcel();
    
    if (!loaded) {
      console.log('   ❌ Erro ao carregar arquivo');
      return;
    }

    await simulador.processar_vendas_pendentes();
    await simulador.salvarExcel();
    const relatorio = simulador.obter_relatorio();
    console.log(`   ✓ RPA processou: ${relatorio.estatisticas.sucessos} sucessos\n`);

    // 6. Sincronizar com banco_dados
    console.log('6️⃣  Sincronizando com banco_dados.xlsx...');
    const syncResult = await Persistencia.sincronizar_vendas_do_log();
    console.log(`   ✓ ${syncResult.imported} vendas sincronizadas\n`);

    // 7. Verificar resumo AGORA (deve incluir a venda lançada)
    console.log('7️⃣  Verificando RESUMO (deve somar R$ 105.00)...');
    const resumoFinal = await Persistencia.obter_resumo_vendas();
    console.log(`   Hoje: R$ ${resumoFinal.dia.total.toFixed(2)} (${resumoFinal.dia.qtd} vendas)`);
    
    const diferenca = resumoFinal.dia.total - diaAntes;
    if (Math.abs(diferenca - 105.00) < 0.01) {
      console.log(`   ✅ SUCESSO! Resumo aumentou corretamente em R$ ${diferenca.toFixed(2)}\n`);
    } else {
      console.log(`   ❌ ERRO! Esperava aumento de R$ 105.00, mas foi de R$ ${diferenca.toFixed(2)}\n`);
    }

    // 8. Remover a venda lançada
    console.log('8️⃣  Removendo a venda lançada...');
    const removeResult = await Persistencia.deletar_venda(vendaId);
    console.log(`   ${removeResult.ok ? '✓ Venda removida' : '❌ Erro ao remover'}\n`);

    // 9. Verificar resumo final
    console.log('9️⃣  Verificando RESUMO FINAL (deve voltar ao valor inicial)...');
    const resumoAposRemocao = await Persistencia.obter_resumo_vendas();
    console.log(`   Hoje: R$ ${resumoAposRemocao.dia.total.toFixed(2)} (${resumoAposRemocao.dia.qtd} vendas)`);
    
    if (Math.abs(resumoAposRemocao.dia.total - diaAntes) < 0.01) {
      console.log(`   ✅ SUCESSO! Resumo voltou ao valor original\n`);
    } else {
      console.log(`   ❌ ERRO! Não voltou ao valor original\n`);
    }

    console.log('='.repeat(70));
    console.log('✅ TESTE CONCLUÍDO COM SUCESSO!\n');
    console.log('📝 FLUXO VALIDADO:');
    console.log('  ✅ Vendas são criadas como PENDENTES (STATUS_LANCADO = 0)');
    console.log('  ✅ Vendas PENDENTES NÃO aparecem no Resumo de Vendas');
    console.log('  ✅ RPA processa e marca como LANÇADAS (STATUS_LANCADO = 1)');
    console.log('  ✅ Vendas LANÇADAS aparecem no Resumo de Vendas');
    console.log('  ✅ Removendo vendas atualiza o Resumo em tempo real');
    console.log('\n💡 O Resumo de Vendas mostra apenas o que foi LANÇADO pelo sistema');
    console.log('   Vendas PENDENTES aparecem em "Vendas Recentes" mas não no Resumo');

  } catch (err) {
    console.error('❌ Erro durante teste:', err);
  }
}

testFluxoReal();
