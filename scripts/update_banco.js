const ExcelJS = require('exceljs');
const path = require('path');

(async () => {
  const file = path.join(__dirname, 'dados', 'banco_dados.xlsx');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet('Vendas');

  // IDs a atualizar
  const updates = {
    'venda_1768679710572_2768': { status: 'registrada', status_destino: 1, data_sinc: '2026-01-17T19:55:13.185Z', status_lancado: 1 },
    'venda_1768679604383_1865': { status: 'registrada', status_destino: 1, data_sinc: '2026-01-17T19:53:28.533Z', status_lancado: 1 },
    'venda_1768679947084_6918': { status: 'registrada', status_destino: 1, data_sinc: '2026-01-17T19:59:10.178Z', status_lancado: 1 }
  };

  ws.eachRow((r, rn) => {
    if (rn > 1) {
      const id = r.getCell(1).value;
      if (updates[id]) {
        r.getCell(8).value = updates[id].status; // STATUS
        r.getCell(11).value = updates[id].status_destino; // STATUS_DESTINO
        r.getCell(12).value = updates[id].data_sinc; // DATA_SINCRONIZACAO
        r.getCell(15).value = updates[id].status_lancado; // STATUS_LANCADO
        console.log(`Updated ${id}`);
      }
    }
  });

  await wb.xlsx.writeFile(file);
  console.log('Banco atualizado');
})();