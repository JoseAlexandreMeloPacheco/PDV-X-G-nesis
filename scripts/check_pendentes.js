const ExcelJS = require('exceljs');
const path = require('path');

(async () => {
  const file = path.join(__dirname, 'dados', 'banco_dados.xlsx');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet('Vendas');
  console.log('Vendas no banco_dados.xlsx:');
  ws.eachRow((row, rowNumber) => {
    if (rowNumber > 1) {
      const id = row.getCell(1).value;
      const statusLancado = row.getCell(14).value; // STATUS_LANCADO is column 14
      console.log(`ID: ${id}, STATUS_LANCADO: ${statusLancado}`);
      if (statusLancado == 0) {
        console.log('  -> PENDENTE');
      }
    }
  });
})();