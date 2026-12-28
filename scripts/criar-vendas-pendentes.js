/**
 * Script para criar vendas pendentes para testar o RPA
 */

const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

const dadosDir = path.join(__dirname, '..', 'dados');
const excelPath = path.join(dadosDir, 'log_financeiro.xlsx');

async function criarVendasPendentes() {
  try {
    console.log('📋 Criando vendas pendentes para teste do RPA...');
    
    // Verificar se arquivo existe
    if (!fs.existsSync(excelPath)) {
      console.error('❌ Arquivo Excel não encontrado:', excelPath);
      return;
    }

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(excelPath);
    
    let ws = wb.getWorksheet('Log Financeiro');
    if (!ws) {
      console.error('❌ Planilha "Log Financeiro" não encontrada');
      return;
    }

    // Adicionar vendas de teste
    const vendasTeste = [
      {
        id: `VENDA-TEST-${Date.now()}-1`,
        categoria: 'Dízimo',
        produto: 'Dízimo Mensal',
        quantidade: 1,
        valor_unitario: 150.00
      },
      {
        id: `VENDA-TEST-${Date.now()}-2`,
        categoria: 'Oferta',
        produto: 'Oferta Livre',
        quantidade: 1,
        valor_unitario: 50.00
      },
      {
        id: `VENDA-TEST-${Date.now()}-3`,
        categoria: 'Batismo',
        produto: 'Taxa de Batismo',
        quantidade: 1,
        valor_unitario: 80.00
      }
    ];

    for (const venda of vendasTeste) {
      const now = new Date();
      const dataHora = now.toISOString().replace('T', ' ').substring(0, 19);
      
      ws.addRow([
        venda.id,
        venda.categoria,
        venda.produto,
        venda.quantidade,
        venda.valor_unitario,
        venda.quantidade * venda.valor_unitario,
        dataHora,
        'registrada',
        'Venda de teste para RPA',
        'sistema-teste',
        0,  // STATUS_DESTINO = 0 (não sincronizado)
        '',
        '',
        0   // STATUS_LANCADO = 0 (pendente)
      ]);
    }

    await wb.xlsx.writeFile(excelPath);
    console.log(`✅ ${vendasTeste.length} vendas pendentes criadas com sucesso!`);
    console.log('🤖 Agora você pode testar o botão "Iniciar Lançamento RPA"');
    
  } catch (err) {
    console.error('❌ Erro ao criar vendas pendentes:', err);
  }
}

criarVendasPendentes();
