const Persistencia = require('../src/persistencia');
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

(async () => {
  try {
    const vendas = await Persistencia.obter_vendas_recentes(1);
    if (!vendas || vendas.length === 0) {
      console.log('Nenhuma venda recente para sincronizar.');
      return;
    }

    const venda = vendas[0];
    console.log('Venda escolhida para sincronizar:', venda.id_venda);

    const DATA_DIR = path.join(__dirname, '..', 'dados');
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const filePath = path.join(DATA_DIR, 'log_financeiro.xlsx');

    const COLUNAS = [
      'ID_PDV','ID_PRODUTO','DATA_HORA','CATEGORIA','PRODUTO','QUANTIDADE','VALOR_UNITARIO','VALOR_TOTAL','OPERADOR','CADASTRADO','STATUS_THEOS','DATA_SINCRONIZACAO','LOG_ERRO_THEOS','OBSERVACOES'
    ];

    const wb = fs.existsSync(filePath) ? new ExcelJS.Workbook() : new ExcelJS.Workbook();
    if (fs.existsSync(filePath)) {
      await wb.xlsx.readFile(filePath);
    }

    let ws = wb.getWorksheet('Log Financeiro');
    if (!ws) ws = wb.addWorksheet('Log Financeiro');

    // If worksheet empty, write header
    if (ws.rowCount === 0) {
      ws.addRow(COLUNAS);
    }

    const row = [];
    row.push(venda.id_venda || '');
    row.push(venda.id_produto || '');
    row.push(venda.data_hora || '');
    row.push(venda.categoria_nome || venda.categoria || '');
    row.push(venda.produto_nome || venda.produto || '');
    row.push(venda.quantidade || 0);
    row.push(venda.valor_unitario || 0);
    row.push(venda.valor_subtotal || 0);
    row.push(venda.usuario || '');
    row.push(venda.cadastrado || 'Sim');
    row.push(venda.status_theos || 0);
    row.push(venda.data_sincronizacao || '');
    row.push(venda.log_erro_theos || '');
    row.push(venda.observacoes || '');

    ws.addRow(row);

    await wb.xlsx.writeFile(filePath);
    console.log('Venda sincronizada para Excel:', filePath);

    // marcar sincronizado no DB
    await Persistencia.marcar_sincronizado_excel(venda.id_venda);
    console.log('Venda marcada como sincronizada no DB.');
  } catch (e) {
    console.error('Erro ao sincronizar venda:', e);
  }
})();
