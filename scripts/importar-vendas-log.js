#!/usr/bin/env node
/**
 * Script para importar vendas do log_financeiro.xlsx para banco_dados.xlsx
 */

const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');

const DATA_DIR = path.join(__dirname, '..', 'dados');
const LOG_FINANCEIRO_PATH = path.join(DATA_DIR, 'log_financeiro.xlsx');
const BANCO_DADOS_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');

async function importarVendas() {
  console.log('🔄 Importando vendas de log_financeiro.xlsx para banco_dados.xlsx...\n');

  // Verificar se log_financeiro.xlsx existe
  if (!fs.existsSync(LOG_FINANCEIRO_PATH)) {
    console.log('❌ Arquivo log_financeiro.xlsx não encontrado');
    return;
  }

  // Carregar log_financeiro.xlsx
  const wbLog = new ExcelJS.Workbook();
  await wbLog.xlsx.readFile(LOG_FINANCEIRO_PATH);
  const wsLog = wbLog.getWorksheet('Log Financeiro');

  if (!wsLog) {
    console.log('❌ Aba "Log Financeiro" não encontrada');
    return;
  }

  // Carregar banco_dados.xlsx
  const wbBanco = new ExcelJS.Workbook();
  if (fs.existsSync(BANCO_DADOS_PATH)) {
    await wbBanco.xlsx.readFile(BANCO_DADOS_PATH);
  }

  // Obter aba Vendas (ou criar)
  let wsVendas = wbBanco.getWorksheet('Vendas');
  if (!wsVendas) {
    wsVendas = wbBanco.addWorksheet('Vendas');
    wsVendas.addRow([
      'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
      'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
      'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO'
    ]);
  }

  // Ler vendas do log
  const header = [];
  let imported = 0;

  wsLog.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      row.eachCell(cell => header.push(cell.value ? cell.value.trim() : ''));
    } else {
      const venda = {};
      row.eachCell((cell, colNumber) => {
        const key = header[colNumber - 1];
        if (key) venda[key] = cell.value;
      });

      console.log('Venda parsed:', venda);

      if (venda.ID_VENDA && venda.STATUS_LANCADO === 1) {
        console.log(`Processando venda ${venda.ID_VENDA}, STATUS_LANCADO=${venda.STATUS_LANCADO}`);
        // Verificar se já existe na aba Vendas
        let exists = false;
        let existingRow = null;
        wsVendas.eachRow((r, rn) => {
          if (rn > 1) { // Pular header
            const idCell = r.getCell(1); // ID_VENDA está na coluna 1
            console.log(`Checking row ${rn}, cell 2 value: ${idCell.value}`);
            if (idCell.value === venda.ID_VENDA) {
              exists = true;
              existingRow = r;
              console.log(`Found existing venda ${venda.ID_VENDA} at row ${rn}`);
            }
          }
        });

        if (!exists) {
          console.log(`Adding new venda ${venda.ID_VENDA}`);
          wsVendas.addRow([
            venda.ID_VENDA,
            venda.CATEGORIA,
            venda.PRODUTO,
            venda.QUANTIDADE,
            venda.VALOR_UNITARIO,
            venda.VALOR_TOTAL,
            venda.DATA_HORA,
            venda.STATUS || 'finalizada',
            venda.OBSERVACOES || '',
            venda.USUARIO || 'sistema',
            venda.STATUS_DESTINO || 2,
            venda.DATA_SINCRONIZACAO || new Date().toISOString(),
            venda.LOG_ERRO_DESTINO || '',
            venda.STATUS_LANCADO || 1
          ]);
          imported++;
        } else {
          console.log(`Updating existing venda ${venda.ID_VENDA}`);
          // Atualizar venda existente
          existingRow.getCell(9).value = venda.STATUS || 'finalizada'; // STATUS
          existingRow.getCell(12).value = venda.STATUS_DESTINO || 2; // STATUS_DESTINO
          existingRow.getCell(13).value = venda.DATA_SINCRONIZACAO || new Date().toISOString(); // DATA_SINCRONIZACAO
          existingRow.getCell(14).value = venda.LOG_ERRO_DESTINO || ''; // LOG_ERRO_DESTINO
          existingRow.getCell(15).value = venda.STATUS_LANCADO || 1; // STATUS_LANCADO
          imported++;
        }
      }
    }
  });

  // Salvar banco_dados.xlsx
  await wbBanco.xlsx.writeFile(BANCO_DADOS_PATH);
  console.log(`✅ ${imported} vendas importadas com sucesso!`);
}

importarVendas().catch(console.error);