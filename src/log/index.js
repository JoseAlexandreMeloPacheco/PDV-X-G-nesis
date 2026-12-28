/**
 * Módulo de Gerenciamento do Log Financeiro
 * 
 * Este módulo é INDEPENDENTE do PDV e da Persistência.
 * Responsável por:
 * - Ler vendas do log_financeiro.xlsx
 * - Atualizar status de processamento (STATUS_LANCADO, STATUS_DESTINO)
 * - Fornecer dados para Resumo Financeiro e RPA
 * 
 * FLUXO:
 * 1. PDV gera log_financeiro.xlsx (uma única vez)
 * 2. Log fica independente
 * 3. Resumo Financeiro → Lê do Log
 * 4. RPA → Lê do Log e atualiza o Log
 * 5. Interface → Mostra status do Log
 */

const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'dados');
const LOG_FINANCEIRO_PATH = path.join(DATA_DIR, 'log_financeiro.xlsx');

/**
 * Garante que o arquivo log_financeiro.xlsx existe
 */
async function ensureLogFinanceiro() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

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
      console.log('✅ [LOG] log_financeiro.xlsx criado com sucesso');
    }
  } catch (err) {
    console.error('❌ [LOG] Erro ao criar log_financeiro.xlsx:', err);
    throw err;
  }
}

/**
 * Lê todas as vendas do log_financeiro.xlsx
 * @returns {Array} Array de objetos com dados das vendas
 */
async function lerVendas() {
  try {
    await ensureLogFinanceiro();
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const ws = wb.getWorksheet('Log Financeiro');
    
    if (!ws) {
      console.warn('⚠️ [LOG] Planilha "Log Financeiro" não encontrada');
      return [];
    }
    
    const vendas = [];
    const header = [];
    
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell(cell => header.push(cell.value));
      } else {
        const venda = {};
        row.eachCell((cell, colNumber) => {
          const key = header[colNumber - 1];
          if (key) venda[key] = cell.value;
        });
        if (venda.ID_VENDA) vendas.push(venda);
      }
    });
    
    return vendas;
  } catch (err) {
    console.error('❌ [LOG] Erro ao ler vendas do log:', err);
    return [];
  }
}

/**
 * Lê apenas vendas pendentes do log (STATUS_LANCADO = 0)
 * @returns {Array} Array de vendas pendentes
 */
async function lerVendasPendentes() {
  try {
    const todasVendas = await lerVendas();
    return todasVendas.filter(v => Number(v.STATUS_LANCADO || 0) === 0);
  } catch (err) {
    console.error('❌ [LOG] Erro ao ler vendas pendentes:', err);
    return [];
  }
}

/**
 * Lê apenas vendas lançadas do log (STATUS_LANCADO = 1)
 * @returns {Array} Array de vendas lançadas
 */
async function lerVendasLancadas() {
  try {
    const todasVendas = await lerVendas();
    return todasVendas.filter(v => Number(v.STATUS_LANCADO || 0) === 1);
  } catch (err) {
    console.error('❌ [LOG] Erro ao ler vendas lançadas:', err);
    return [];
  }
}

/**
 * Atualiza o status de uma venda no log
 * @param {string} idVenda - ID da venda a ser atualizada
 * @param {Object} dadosAtualizacao - Dados para atualizar (STATUS_LANCADO, STATUS_DESTINO, etc)
 * @returns {boolean} true se atualizado com sucesso
 */
async function atualizarStatusVenda(idVenda, dadosAtualizacao) {
  try {
    await ensureLogFinanceiro();
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const ws = wb.getWorksheet('Log Financeiro');
    
    if (!ws) {
      throw new Error('Planilha "Log Financeiro" não encontrada');
    }
    
    const header = [];
    let vendaAtualizada = false;
    
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell(cell => header.push(cell.value));
      } else {
        const idCell = row.getCell(1); // ID_VENDA está na coluna 1
        
        if (idCell.value == idVenda) {
          // Atualizar campos conforme dadosAtualizacao
          Object.keys(dadosAtualizacao).forEach(campo => {
            const colIndex = header.indexOf(campo) + 1;
            if (colIndex > 0) {
              row.getCell(colIndex).value = dadosAtualizacao[campo];
            }
          });
          
          // Adicionar timestamp de atualização
          const dataSincCol = header.indexOf('DATA_SINCRONIZACAO') + 1;
          if (dataSincCol > 0) {
            row.getCell(dataSincCol).value = new Date().toISOString();
          }
          
          vendaAtualizada = true;
        }
      }
    });
    
    if (vendaAtualizada) {
      await wb.xlsx.writeFile(LOG_FINANCEIRO_PATH);
      console.log(`✅ [LOG] Venda ${idVenda} atualizada no log`);
      return true;
    } else {
      console.warn(`⚠️ [LOG] Venda ${idVenda} não encontrada no log`);
      return false;
    }
  } catch (err) {
    console.error(`❌ [LOG] Erro ao atualizar venda ${idVenda}:`, err);
    return false;
  }
}

/**
 * Adiciona uma nova venda ao log
 * @param {Object} dadosVenda - Dados da venda a ser adicionada
 * @returns {boolean} true se adicionado com sucesso
 */
async function adicionarVenda(dadosVenda) {
  try {
    await ensureLogFinanceiro();
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const ws = wb.getWorksheet('Log Financeiro');
    
    if (!ws) {
      throw new Error('Planilha "Log Financeiro" não encontrada');
    }
    
    // Preparar dados da linha
    const novaLinha = [
      dadosVenda.ID_VENDA || '',
      dadosVenda.CATEGORIA || '',
      dadosVenda.PRODUTO || '',
      dadosVenda.QUANTIDADE || 0,
      dadosVenda.VALOR_UNITARIO || 0,
      dadosVenda.VALOR_TOTAL || 0,
      dadosVenda.DATA_HORA || new Date().toISOString(),
      dadosVenda.STATUS || 'PENDENTE',
      dadosVenda.OBSERVACOES || '',
      dadosVenda.USUARIO || '',
      dadosVenda.STATUS_DESTINO || 0,
      dadosVenda.DATA_SINCRONIZACAO || '',
      dadosVenda.LOG_ERRO_DESTINO || '',
      dadosVenda.STATUS_LANCADO || 0
    ];
    
    ws.addRow(novaLinha);
    await wb.xlsx.writeFile(LOG_FINANCEIRO_PATH);
    
    console.log(`✅ [LOG] Venda ${dadosVenda.ID_VENDA} adicionada ao log`);
    return true;
  } catch (err) {
    console.error('❌ [LOG] Erro ao adicionar venda ao log:', err);
    return false;
  }
}

/**
 * Calcula resumo financeiro baseado apenas no log
 * @returns {Object} Resumo com totais de dia/semana/mês
 */
async function obterResumoFinanceiro() {
  try {
    const vendasLancadas = await lerVendasLancadas();
    
    const agora = new Date();
    const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    const semanaAtras = new Date(hoje.getTime() - 6 * 24 * 60 * 60 * 1000);
    const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
    
    const calcularResumo = (filtro) => {
      const vendasFiltradas = vendasLancadas.filter(filtro);
      return {
        total: vendasFiltradas.reduce((sum, v) => sum + (Number(v.VALOR_TOTAL) || 0), 0),
        qtd: vendasFiltradas.length
      };
    };
    
    return {
      dia: calcularResumo(v => {
        const dataVenda = new Date(v.DATA_HORA);
        return dataVenda >= hoje;
      }),
      semana: calcularResumo(v => {
        const dataVenda = new Date(v.DATA_HORA);
        return dataVenda >= semanaAtras;
      }),
      mes: calcularResumo(v => {
        const dataVenda = new Date(v.DATA_HORA);
        return dataVenda >= inicioMes;
      })
    };
  } catch (err) {
    console.error('❌ [LOG] Erro ao obter resumo financeiro:', err);
    return {
      dia: { total: 0, qtd: 0 },
      semana: { total: 0, qtd: 0 },
      mes: { total: 0, qtd: 0 }
    };
  }
}

/**
 * Marca uma venda como lançada com sucesso
 * @param {string} idVenda - ID da venda
 * @returns {boolean} true se atualizado com sucesso
 */
async function marcarComoLancada(idVenda) {
  return await atualizarStatusVenda(idVenda, {
    STATUS_LANCADO: 1,
    STATUS_DESTINO: 2, // 2 = Sucesso
    STATUS: 'LANÇADO'
  });
}

/**
 * Marca uma venda como erro no lançamento
 * @param {string} idVenda - ID da venda
 * @param {string} mensagemErro - Mensagem de erro
 * @returns {boolean} true se atualizado com sucesso
 */
async function marcarComoErro(idVenda, mensagemErro = '') {
  return await atualizarStatusVenda(idVenda, {
    STATUS_LANCADO: 0,
    STATUS_DESTINO: 3, // 3 = Erro
    LOG_ERRO_DESTINO: mensagemErro,
    STATUS: 'ERRO'
  });
}

/**
 * Deleta uma venda específica do log
 * @param {string} idVenda - ID da venda a deletar
 * @returns {boolean} true se deletado com sucesso
 */
async function deletarVenda(idVenda) {
  try {
    await ensureLogFinanceiro();
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const ws = wb.getWorksheet('Log Financeiro');
    
    if (!ws) {
      throw new Error('Planilha "Log Financeiro" não encontrada');
    }
    
    let deletado = false;
    const linhasParaRemover = [];
    
    ws.eachRow((row, rowNumber) => {
      if (rowNumber > 1) { // Pular cabeçalho
        const idCell = row.getCell(1); // ID_VENDA está na coluna 1
        if (idCell.value == idVenda) {
          linhasParaRemover.push(rowNumber);
          deletado = true;
        }
      }
    });
    
    // Remover linhas em ordem reversa para não deslocar índices
    linhasParaRemover.sort((a, b) => b - a);
    linhasParaRemover.forEach(rowNumber => {
      ws.spliceRows(rowNumber, 1);
    });
    
    if (deletado) {
      await wb.xlsx.writeFile(LOG_FINANCEIRO_PATH);
      console.log(`✅ [LOG] Venda ${idVenda} deletada do log`);
      return true;
    } else {
      console.warn(`⚠️ [LOG] Venda ${idVenda} não encontrada no log para deletar`);
      return false;
    }
  } catch (err) {
    console.error(`❌ [LOG] Erro ao deletar venda ${idVenda}:`, err);
    return false;
  }
}

/**
 * Limpa completamente o log_financeiro (remove todas as vendas)
 * Mantém apenas o cabeçalho
 * @returns {boolean} true se limpado com sucesso
 */
async function limparTodo() {
  try {
    await ensureLogFinanceiro();
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const ws = wb.getWorksheet('Log Financeiro');
    
    if (!ws) {
      throw new Error('Planilha "Log Financeiro" não encontrada');
    }
    
    const totalRows = ws.rowCount;
    
    // Remover todas as linhas de dados (deixar apenas cabeçalho)
    if (totalRows > 1) {
      ws.spliceRows(2, totalRows - 1);
    }
    
    await wb.xlsx.writeFile(LOG_FINANCEIRO_PATH);
    console.log(`✅ [LOG] Log financeiro limpo completamente (${totalRows - 1} registros removidos)`);
    return true;
  } catch (err) {
    console.error('❌ [LOG] Erro ao limpar log financeiro:', err);
    return false;
  }
}

/**
 * 🔄 SINCRONIZAÇÃO BIDIRECIONAL
 * Sincroniza exclusões do banco_dados para o log_financeiro
 * Quando uma venda é deletada do banco, também remove do log
 * @param {Array} idVendasParaRemover - Array de IDs de vendas a remover do log
 * @returns {Object} Resultado da sincronização {ok: boolean, removidas: number}
 */
async function sincronizarDelecoes(idVendasParaRemover = []) {
  try {
    if (!Array.isArray(idVendasParaRemover) || idVendasParaRemover.length === 0) {
      console.log('📋 [LOG] Nenhuma venda para sincronizar deletions');
      return { ok: true, removidas: 0 };
    }

    await ensureLogFinanceiro();
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const ws = wb.getWorksheet('Log Financeiro');
    
    if (!ws) {
      throw new Error('Planilha "Log Financeiro" não encontrada');
    }
    
    const linhasParaRemover = [];
    let removidas = 0;
    
    // Encontrar todas as linhas que devem ser removidas
    ws.eachRow((row, rowNumber) => {
      if (rowNumber > 1) { // Pular cabeçalho
        const idCell = row.getCell(1); // ID_VENDA está na coluna 1
        if (idVendasParaRemover.includes(idCell.value)) {
          linhasParaRemover.push(rowNumber);
          removidas++;
        }
      }
    });
    
    // Remover linhas em ordem reversa para não deslocar índices
    linhasParaRemover.sort((a, b) => b - a);
    linhasParaRemover.forEach(rowNumber => {
      ws.spliceRows(rowNumber, 1);
    });
    
    if (removidas > 0) {
      await wb.xlsx.writeFile(LOG_FINANCEIRO_PATH);
      console.log(`🔄 [LOG] ${removidas} venda(s) sincronizada(s) do banco_dados para log_financeiro`);
      return { ok: true, removidas };
    } else {
      console.log('ℹ️ [LOG] Nenhuma venda encontrada para sincronizar no log');
      return { ok: true, removidas: 0 };
    }
  } catch (err) {
    console.error('❌ [LOG] Erro ao sincronizar deletions:', err);
    return { ok: false, error: String(err), removidas: 0 };
  }
}

/**
 * 🔍 VERIFICAÇÃO DE INTEGRIDADE
 * Verifica inconsistências entre banco_dados.xlsx e log_financeiro.xlsx
 * Retorna quais vendas estão em um arquivo e não no outro
 * @returns {Object} Inconsistências encontradas
 */
async function verificarIntegridade() {
  try {
    const path = require('path');
    const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'dados');
    const BANCO_DADOS_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');
    
    // Ler log_financeiro
    const venddasLog = await lerVendas();
    const idsLog = new Set(venddasLog.map(v => v.ID_VENDA));
    
    // Ler banco_dados
    let idsBanco = new Set();
    if (fs.existsSync(BANCO_DADOS_PATH)) {
      const wbBanco = new ExcelJS.Workbook();
      await wbBanco.xlsx.readFile(BANCO_DADOS_PATH);
      const wsBanco = wbBanco.getWorksheet('Vendas');
      
      if (wsBanco) {
        wsBanco.eachRow((row, rowNumber) => {
          if (rowNumber > 1) {
            const id = row.getCell(1).value;
            if (id) idsBanco.add(id);
          }
        });
      }
    }
    
    // Encontrar inconsistências
    const apenasNoBanco = [...idsBanco].filter(id => !idsLog.has(id));
    const apenasNoLog = [...idsLog].filter(id => !idsBanco.has(id));
    
    const resultado = {
      ok: true,
      consistente: apenasNoBanco.length === 0 && apenasNoLog.length === 0,
      apenasNoBanco,
      apenasNoLog,
      totalBanco: idsBanco.size,
      totalLog: idsLog.size,
      divergencias: apenasNoBanco.length + apenasNoLog.length
    };
    
    console.log('🔍 [LOG] Verificação de integridade:');
    console.log(`   ✓ Total no banco_dados: ${resultado.totalBanco}`);
    console.log(`   ✓ Total no log_financeiro: ${resultado.totalLog}`);
    console.log(`   ✓ Inconsistências: ${resultado.divergencias}`);
    if (apenasNoBanco.length > 0) {
      console.log(`   ⚠️  Apenas no banco: ${apenasNoBanco.join(', ')}`);
    }
    if (apenasNoLog.length > 0) {
      console.log(`   ⚠️  Apenas no log: ${apenasNoLog.join(', ')}`);
    }
    
    return resultado;
  } catch (err) {
    console.error('❌ [LOG] Erro ao verificar integridade:', err);
    return {
      ok: false,
      error: String(err),
      consistente: false,
      divergencias: -1
    };
  }
}

/**
 * 🔧 SINCRONIZAR TUDO
 * Faz uma sincronização completa entre banco_dados e log_financeiro
 * Garante que o log tenha apenas vendas que existem no banco (após remoções)
 * @returns {Object} Resultado da sincronização completa
 */
async function sincronizarCompleto() {
  try {
    console.log('🔄 [LOG] Iniciando sincronização completa...');
    
    // 1. Verificar integridade
    const integridade = await verificarIntegridade();
    
    // 2. Se há vendas apenas no log (não estão no banco), remover do log
    if (integridade.apenasNoLog && integridade.apenasNoLog.length > 0) {
      console.log(`🔄 [LOG] Removendo ${integridade.apenasNoLog.length} venda(s) do log que não existem no banco...`);
      await sincronizarDelecoes(integridade.apenasNoLog);
    }
    
    // 3. Verificar novamente
    const verificacaoFinal = await verificarIntegridade();
    
    const resultado = {
      ok: verificacaoFinal.consistente,
      remocoes: integridade.apenasNoLog ? integridade.apenasNoLog.length : 0,
      consistente: verificacaoFinal.consistente,
      detalhes: verificacaoFinal
    };
    
    console.log(`✅ [LOG] Sincronização completa finalizada: ${resultado.ok ? 'SUCESSO' : 'COM PROBLEMAS'}`);
    return resultado;
  } catch (err) {
    console.error('❌ [LOG] Erro na sincronização completa:', err);
    return { ok: false, error: String(err) };
  }
}

module.exports = {
  ensureLogFinanceiro,
  lerVendas,
  lerVendasPendentes,
  lerVendasLancadas,
  atualizarStatusVenda,
  adicionarVenda,
  obterResumoFinanceiro,
  marcarComoLancada,
  marcarComoErro,
  deletarVenda,
  limparTodo,
  sincronizarDelecoes,
  verificarIntegridade,
  sincronizarCompleto,
  LOG_FINANCEIRO_PATH
};
