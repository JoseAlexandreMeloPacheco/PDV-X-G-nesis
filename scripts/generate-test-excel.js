const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

(async () => {
  try {
    const DATA_DIR = path.join(__dirname, '..', 'dados');
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const filePath = path.join(DATA_DIR, 'log_financeiro.xlsx');

    const COLUNAS = [
      'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
      'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
      'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO'
    ];

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Log Financeiro');

    ws.addRow(COLUNAS);

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    // sample rows
    ws.addRow([
      uuidv4(), 'Missa', 'Intenção de Missa', 1, 0.00, 0.00, fmt, 'registrada', '', 'operador', 0, '', '', 0
    ]);

    ws.addRow([
      uuidv4(), 'Art. Religiosos', 'Terço', 2, 15.00, 30.00, fmt, 'registrada', '', 'operador', 0, '', '', 0
    ]);

    await wb.xlsx.writeFile(filePath);
    console.log('Arquivo criado em:', filePath);
  } catch (e) {
    console.error('Erro ao gerar Excel de teste:', e);
    process.exit(1);
  }
})();
