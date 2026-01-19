const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');

(async () => {
  const DATA_DIR = path.join(__dirname, '..', 'dados');
  const BANCO_DADOS_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');

  if (!fs.existsSync(BANCO_DADOS_PATH)) {
    console.error('❌ Banco de dados não encontrado:', BANCO_DADOS_PATH);
    console.log('   Arquivo esperado: banco_dados.xlsx');
    return;
  }

  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    const ws = wb.getWorksheet('Produtos');

    if (!ws) {
      console.log('❌ Planilha "Produtos" não encontrada no arquivo Excel.');
      return;
    }

    const categorias = new Map();
    const header = [];
    let count = 0;

    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell(cell => header.push(cell.value));
      } else {
        const obj = {};
        row.eachCell((cell, colNumber) => {
          const key = header[colNumber - 1];
          if (key) obj[key] = cell.value;
        });
        
        // Extrair categoria única
        if (obj.ID_CATEGORIA && !categorias.has(obj.ID_CATEGORIA)) {
          categorias.set(obj.ID_CATEGORIA, {
            ID_CATEGORIA: obj.ID_CATEGORIA,
            NOME: obj.CATEGORIA_NOME,
            ICONE: obj.CATEGORIA_ICONE
          });
          count++;
        }
      }
    });

    if (count === 0) {
      console.log('ℹ️ Nenhuma categoria encontrada no Excel.');
    } else {
      console.log(`✅ ${count} categorias encontradas no Excel (banco_dados.xlsx):`);
      Array.from(categorias.values()).forEach(cat => {
        console.log(`   - ${cat.ICONE || '📁'} ${cat.NOME} (${cat.ID_CATEGORIA})`);
      });
    }
  } catch (e) {
    console.error('❌ Erro ao consultar categorias:', e);

  }
})();