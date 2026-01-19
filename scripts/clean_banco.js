const ExcelJS = require('exceljs');
const path = require('path');

(async () => {
  const file = path.join(__dirname, 'dados', 'banco_dados.xlsx');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet('Vendas');

  // Remover linhas duplicadas (a partir da linha 6)
  const totalRows = ws.rowCount;
  for (let i = totalRows; i > 5; i--) {
    ws.spliceRows(i, 1);
  }

  await wb.xlsx.writeFile(file);
  console.log('Duplicatas removidas');
})();