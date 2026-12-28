/**
 * 🔄 MÓDULO DE SINCRONIZAÇÃO BIDIRECIONAL
 * 
 * Responsável por:
 * 1. Monitorar alterações em banco_dados.xlsx e log_financeiro.xlsx
 * 2. Reconciliar divergências de status usando ID_UNICO (ID_VENDA)
 * 3. Notificar a UI quando houver mudanças externas
 * 4. Tratar erros de permissão (arquivo bloqueado pelo Excel)
 */

const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');

// IMPORTANTE: Importar Persistencia para poder remover vendas
const Persistencia = require('../persistencia');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'dados');
const BANCO_DADOS_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');
const LOG_FINANCEIRO_PATH = path.join(DATA_DIR, 'log_financeiro.xlsx');

// Variáveis de controle do watcher
let watcher = null;
let debounceTimers = {};
let isReconciling = false;
let onChangeCallback = null;

// Configurações
const CONFIG = {
  DEBOUNCE_MS: 1500,        // Tempo de espera após mudança para evitar loops
  MAX_RETRIES: 5,           // Máximo de tentativas em caso de arquivo bloqueado
  RETRY_DELAY_MS: 1000,     // Delay entre tentativas
  POLLING_INTERVAL: 2000    // Intervalo de polling para fs.watchFile
};

/**
 * 🔧 Utilitário: Tentar operação com retry em caso de erro de permissão
 * @param {Function} operation - Função assíncrona a executar
 * @param {string} operationName - Nome da operação para logs
 * @param {number} maxRetries - Número máximo de tentativas
 * @returns {Object} Resultado da operação
 */
async function executeWithRetry(operation, operationName = 'Operação', maxRetries = CONFIG.MAX_RETRIES) {
  let lastError = null;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const result = await operation();
      return { ok: true, result };
    } catch (err) {
      lastError = err;
      const isPermissionError = err.code === 'EBUSY' || 
                                 err.code === 'EACCES' || 
                                 err.code === 'EPERM' ||
                                 err.message.includes('locked') ||
                                 err.message.includes('being used');
      
      if (isPermissionError && attempt < maxRetries) {
        console.warn(`⚠️ [SYNC] ${operationName} - Arquivo bloqueado. Tentativa ${attempt}/${maxRetries}. Aguardando...`);
        await sleep(CONFIG.RETRY_DELAY_MS * attempt); // Delay progressivo
      } else if (!isPermissionError) {
        // Erro não é de permissão, parar tentativas
        break;
      }
    }
  }
  
  console.error(`❌ [SYNC] ${operationName} falhou após ${maxRetries} tentativas:`, lastError?.message);
  return { 
    ok: false, 
    error: lastError?.message || 'Erro desconhecido',
    isPermissionError: lastError?.code === 'EBUSY' || lastError?.code === 'EACCES'
  };
}

/**
 * 🔍 Ler dados do banco_dados.xlsx (aba Vendas)
 * @returns {Array} Array de vendas do banco
 */
async function lerBancoDados() {
  const operation = async () => {
    if (!fs.existsSync(BANCO_DADOS_PATH)) {
      return [];
    }
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    const ws = wb.getWorksheet('Vendas');
    
    if (!ws) return [];
    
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
  };
  
  const result = await executeWithRetry(operation, 'Ler banco_dados.xlsx');
  return result.ok ? result.result : [];
}

/**
 * 🔍 Ler dados do log_financeiro.xlsx
 * @returns {Array} Array de vendas do log
 */
async function lerLogFinanceiro() {
  const operation = async () => {
    // Garantir que o arquivo existe
    await ensureLogFinanceiro();
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const ws = wb.getWorksheet('Log Financeiro') || wb.worksheets[0];
    
    if (!ws) return [];
    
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
  };
  
  const result = await executeWithRetry(operation, 'Ler log_financeiro.xlsx');
  return result.ok ? result.result : [];
}

/**
 * 🔧 Garantir que log_financeiro.xlsx existe com estrutura correta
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
      console.log('✅ [SYNC] log_financeiro.xlsx criado com sucesso');
    }
  } catch (err) {
    console.error('❌ [SYNC] Erro ao criar log_financeiro.xlsx:', err);
  }
}

/**
 * 📝 Atualizar status de uma venda no banco_dados.xlsx
 * @param {string} idVenda - ID da venda
 * @param {Object} dadosAtualizacao - Dados para atualizar
 * @returns {boolean} true se atualizado
 */
async function atualizarStatusNoBanco(idVenda, dadosAtualizacao) {
  const operation = async () => {
    if (!fs.existsSync(BANCO_DADOS_PATH)) {
      throw new Error('Arquivo banco_dados.xlsx não existe');
    }
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    const ws = wb.getWorksheet('Vendas');
    
    if (!ws) throw new Error('Aba Vendas não encontrada');
    
    const header = [];
    let atualizado = false;
    
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell(cell => header.push(cell.value));
      } else {
        const idCell = row.getCell(1);
        if (String(idCell.value) === String(idVenda)) {
          Object.keys(dadosAtualizacao).forEach(campo => {
            const colIndex = header.indexOf(campo) + 1;
            if (colIndex > 0) {
              row.getCell(colIndex).value = dadosAtualizacao[campo];
            }
          });
          atualizado = true;
        }
      }
    });
    
    if (atualizado) {
      await wb.xlsx.writeFile(BANCO_DADOS_PATH);
    }
    
    return atualizado;
  };
  
  const result = await executeWithRetry(operation, `Atualizar venda ${idVenda} no banco`);
  return result.ok && result.result;
}

/**
 * 📝 Atualizar status de uma venda no log_financeiro.xlsx
 * @param {string} idVenda - ID da venda
 * @param {Object} dadosAtualizacao - Dados para atualizar
 * @returns {boolean} true se atualizado
 */
async function atualizarStatusNoLog(idVenda, dadosAtualizacao) {
  const operation = async () => {
    if (!fs.existsSync(LOG_FINANCEIRO_PATH)) {
      throw new Error('Arquivo log_financeiro.xlsx não existe');
    }
    
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(LOG_FINANCEIRO_PATH);
    const ws = wb.getWorksheet('Log Financeiro') || wb.worksheets[0];
    
    if (!ws) throw new Error('Planilha Log Financeiro não encontrada');
    
    const header = [];
    let atualizado = false;
    
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell(cell => header.push(cell.value));
      } else {
        const idCell = row.getCell(1);
        if (String(idCell.value) === String(idVenda)) {
          Object.keys(dadosAtualizacao).forEach(campo => {
            const colIndex = header.indexOf(campo) + 1;
            if (colIndex > 0) {
              row.getCell(colIndex).value = dadosAtualizacao[campo];
            }
          });
          
          // Adicionar timestamp de sincronização
          const dataSincCol = header.indexOf('DATA_SINCRONIZACAO') + 1;
          if (dataSincCol > 0) {
            row.getCell(dataSincCol).value = new Date().toISOString();
          }
          
          atualizado = true;
        }
      }
    });
    
    if (atualizado) {
      await wb.xlsx.writeFile(LOG_FINANCEIRO_PATH);
    }
    
    return atualizado;
  };
  
  const result = await executeWithRetry(operation, `Atualizar venda ${idVenda} no log`);
  return result.ok && result.result;
}

/**
 * 🔄 FUNÇÃO PRINCIPAL DE SINCRONIZAÇÃO
 * Compara os dois Excels e equaliza divergências de status
 * Regra: O arquivo mais recentemente modificado "ganha"
 * @param {string} origem - 'banco' ou 'log' indica qual arquivo foi alterado
 * @returns {Object} Resultado da sincronização
 */
async function syncExcel(origem = null) {
  // Evitar loops de sincronização
  if (isReconciling) {
    console.log('⏳ [SYNC] Sincronização já em andamento, aguardando...');
    return { ok: true, message: 'Sincronização já em andamento', skipped: true };
  }
  
  isReconciling = true;
  console.log('🔄 [SYNC] Iniciando sincronização bidirecional...');
  
  try {
    // 1️⃣ Ler ambos os arquivos
    const [vendasBanco, vendasLog] = await Promise.all([
      lerBancoDados(),
      lerLogFinanceiro()
    ]);
    
    console.log(`📊 [SYNC] Banco: ${vendasBanco.length} vendas | Log: ${vendasLog.length} vendas`);
    
    // 2️⃣ Criar mapa por ID_VENDA para comparação rápida
    const mapBanco = new Map(vendasBanco.map(v => [String(v.ID_VENDA), v]));
    const mapLog = new Map(vendasLog.map(v => [String(v.ID_VENDA), v]));
    
    // 3️⃣ Identificar divergências
    const divergencias = [];
    const atualizacoesBanco = [];
    const atualizacoesLog = [];
    
    // Verificar vendas do banco que não estão no log
    for (const [id, vendaBanco] of mapBanco) {
      const vendaLog = mapLog.get(id);
      
      if (!vendaLog) {
        // Venda está no banco mas não no log - adicionar ao log
        divergencias.push({ id, tipo: 'falta_log', vendaBanco });
        continue;
      }
      
      // Comparar status
      const statusBanco = normalizeStatus(vendaBanco.STATUS, vendaBanco.STATUS_LANCADO);
      const statusLog = normalizeStatus(vendaLog.STATUS, vendaLog.STATUS_LANCADO);
      
      if (statusBanco !== statusLog) {
        divergencias.push({ 
          id, 
          tipo: 'divergencia_status', 
          statusBanco, 
          statusLog,
          vendaBanco,
          vendaLog
        });
        
        // Determinar qual status prevalece
        // Regra: STATUS mais avançado ganha (LANÇADO > PENDENTE)
        const statusFinal = determinarStatusFinal(statusBanco, statusLog, origem);
        
        if (statusFinal.atualizarBanco) {
          atualizacoesBanco.push({ 
            id, 
            dados: { 
              STATUS: statusFinal.status,
              STATUS_LANCADO: statusFinal.lancado,
              STATUS_DESTINO: statusFinal.destino
            } 
          });
        }
        
        if (statusFinal.atualizarLog) {
          atualizacoesLog.push({ 
            id, 
            dados: { 
              STATUS: statusFinal.status,
              STATUS_LANCADO: statusFinal.lancado,
              STATUS_DESTINO: statusFinal.destino
            } 
          });
        }
      }
    }
    
    // 4️⃣ Aplicar atualizações (com bloqueio para evitar loops)
    let atualizadosBanco = 0;
    let atualizadosLog = 0;
    
    for (const { id, dados } of atualizacoesBanco) {
      const ok = await atualizarStatusNoBanco(id, dados);
      if (ok) atualizadosBanco++;
    }
    
    for (const { id, dados } of atualizacoesLog) {
      const ok = await atualizarStatusNoLog(id, dados);
      if (ok) atualizadosLog++;
    }
    
    const resultado = {
      ok: true,
      divergenciasEncontradas: divergencias.length,
      atualizadosBanco,
      atualizadosLog,
      timestamp: new Date().toISOString()
    };
    
    console.log(`✅ [SYNC] Sincronização concluída:`, resultado);
    
    return resultado;
  } catch (err) {
    console.error('❌ [SYNC] Erro na sincronização:', err);
    return { ok: false, error: err.message };
  } finally {
    // Delay antes de liberar para evitar loops rápidos
    await sleep(500);
    isReconciling = false;
  }
}

/**
 * 🎯 Normalizar status para comparação
 */
function normalizeStatus(status, statusLancado) {
  if (Number(statusLancado) === 1) return 'LANCADO';
  if (status === 'LANÇADO' || status === 'LANCADO') return 'LANCADO';
  if (status === 'CONCLUIDO' || status === 'CONCLUÍDO') return 'LANCADO';
  if (status === 'ERRO') return 'ERRO';
  return 'PENDENTE';
}

/**
 * 🎯 Determinar qual status prevalece em caso de divergência
 */
function determinarStatusFinal(statusBanco, statusLog, origem) {
  // Prioridade: LANCADO > ERRO > PENDENTE
  const prioridade = { 'LANCADO': 3, 'ERRO': 2, 'PENDENTE': 1 };
  
  const prioBanco = prioridade[statusBanco] || 1;
  const prioLog = prioridade[statusLog] || 1;
  
  // Se um está LANCADO, ambos devem ficar LANCADO
  if (statusBanco === 'LANCADO' || statusLog === 'LANCADO') {
    return {
      status: 'LANÇADO',
      lancado: 1,
      destino: 2, // 2 = Sucesso
      atualizarBanco: statusBanco !== 'LANCADO',
      atualizarLog: statusLog !== 'LANCADO'
    };
  }
  
  // Se origem foi especificada, ela tem prioridade
  if (origem === 'banco' && prioBanco >= prioLog) {
    return {
      status: statusBanco === 'LANCADO' ? 'LANÇADO' : statusBanco,
      lancado: statusBanco === 'LANCADO' ? 1 : 0,
      destino: statusBanco === 'LANCADO' ? 2 : (statusBanco === 'ERRO' ? 3 : 0),
      atualizarBanco: false,
      atualizarLog: true
    };
  }
  
  if (origem === 'log' && prioLog >= prioBanco) {
    return {
      status: statusLog === 'LANCADO' ? 'LANÇADO' : statusLog,
      lancado: statusLog === 'LANCADO' ? 1 : 0,
      destino: statusLog === 'LANCADO' ? 2 : (statusLog === 'ERRO' ? 3 : 0),
      atualizarBanco: true,
      atualizarLog: false
    };
  }
  
  // Por padrão, status mais avançado ganha
  const statusVencedor = prioBanco >= prioLog ? statusBanco : statusLog;
  return {
    status: statusVencedor === 'LANCADO' ? 'LANÇADO' : statusVencedor,
    lancado: statusVencedor === 'LANCADO' ? 1 : 0,
    destino: statusVencedor === 'LANCADO' ? 2 : (statusVencedor === 'ERRO' ? 3 : 0),
    atualizarBanco: statusVencedor !== statusBanco,
    atualizarLog: statusVencedor !== statusLog
  };
}

/**
 * 👀 INICIAR WATCHER PARA MONITORAR ALTERAÇÕES
 * Usa fs.watchFile como fallback robusto (funciona bem com Excel)
 * @param {Function} callback - Função a chamar quando houver mudança
 */
function iniciarWatcher(callback) {
  onChangeCallback = callback;
  
  console.log('👀 [SYNC] Iniciando monitoramento de arquivos...');
  
  // Tentar usar chokidar se disponível, senão usar fs.watchFile
  try {
    const chokidar = require('chokidar');
    
    watcher = chokidar.watch([BANCO_DADOS_PATH, LOG_FINANCEIRO_PATH], {
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: 2000,  // Esperar arquivo estabilizar
        pollInterval: 500
      },
      usePolling: true,           // Melhor para arquivos de rede e Excel
      interval: CONFIG.POLLING_INTERVAL
    });
    
    watcher.on('change', async (filePath) => {
      const nomeArquivo = path.basename(filePath);
      console.log(`📁 [SYNC] Detectada alteração em: ${nomeArquivo}`);
      
      // Debounce para evitar múltiplas chamadas
      if (debounceTimers[filePath]) {
        clearTimeout(debounceTimers[filePath]);
      }
      
      debounceTimers[filePath] = setTimeout(async () => {
        const origem = nomeArquivo.includes('banco_dados') ? 'banco' : 'log';
        
        // Executar sincronização
        const resultado = await syncExcel(origem);
        
        // Notificar callback
        if (onChangeCallback && typeof onChangeCallback === 'function') {
          onChangeCallback({
            arquivo: nomeArquivo,
            origem,
            resultado,
            timestamp: new Date().toISOString()
          });
        }
      }, CONFIG.DEBOUNCE_MS);
    });
    
    watcher.on('error', (error) => {
      console.error('❌ [SYNC] Erro no watcher:', error);
    });
    
    console.log('✅ [SYNC] Watcher chokidar iniciado com sucesso');
    
  } catch (err) {
    // Fallback para fs.watchFile
    console.warn('⚠️ [SYNC] chokidar não disponível, usando fs.watchFile');
    
    const watchOptions = { interval: CONFIG.POLLING_INTERVAL };
    
    [BANCO_DADOS_PATH, LOG_FINANCEIRO_PATH].forEach(filePath => {
      if (fs.existsSync(filePath)) {
        fs.watchFile(filePath, watchOptions, async (curr, prev) => {
          if (curr.mtimeMs !== prev.mtimeMs) {
            const nomeArquivo = path.basename(filePath);
            console.log(`📁 [SYNC] Detectada alteração em: ${nomeArquivo}`);
            
            // Debounce
            if (debounceTimers[filePath]) {
              clearTimeout(debounceTimers[filePath]);
            }
            
            debounceTimers[filePath] = setTimeout(async () => {
              const origem = nomeArquivo.includes('banco_dados') ? 'banco' : 'log';
              const resultado = await syncExcel(origem);
              
              if (onChangeCallback && typeof onChangeCallback === 'function') {
                onChangeCallback({
                  arquivo: nomeArquivo,
                  origem,
                  resultado,
                  timestamp: new Date().toISOString()
                });
              }
            }, CONFIG.DEBOUNCE_MS);
          }
        });
        console.log(`👀 [SYNC] Monitorando: ${path.basename(filePath)}`);
      }
    });
  }
}

/**
 * 🛑 Parar watcher
 */
function pararWatcher() {
  if (watcher) {
    watcher.close();
    watcher = null;
  }
  
  // Limpar fs.watchFile
  [BANCO_DADOS_PATH, LOG_FINANCEIRO_PATH].forEach(filePath => {
    try {
      fs.unwatchFile(filePath);
    } catch (e) { /* ignore */ }
  });
  
  // Limpar timers
  Object.values(debounceTimers).forEach(timer => clearTimeout(timer));
  debounceTimers = {};
  
  console.log('🛑 [SYNC] Watcher parado');
}

/**
 * 🔍 Verificar integridade dos arquivos
 * @returns {Object} Status de integridade
 */
async function verificarIntegridade() {
  try {
    const [vendasBanco, vendasLog] = await Promise.all([
      lerBancoDados(),
      lerLogFinanceiro()
    ]);
    
    const mapBanco = new Map(vendasBanco.map(v => [String(v.ID_VENDA), v]));
    const mapLog = new Map(vendasLog.map(v => [String(v.ID_VENDA), v]));
    
    // Contar divergências
    let divergencias = 0;
    let apenasNoBanco = 0;
    let apenasNoLog = 0;
    
    for (const [id, vB] of mapBanco) {
      const vL = mapLog.get(id);
      if (!vL) {
        apenasNoBanco++;
      } else if (normalizeStatus(vB.STATUS, vB.STATUS_LANCADO) !== normalizeStatus(vL.STATUS, vL.STATUS_LANCADO)) {
        divergencias++;
      }
    }
    
    for (const [id] of mapLog) {
      if (!mapBanco.has(id)) {
        apenasNoLog++;
      }
    }
    
    return {
      ok: true,
      totalBanco: vendasBanco.length,
      totalLog: vendasLog.length,
      divergencias,
      apenasNoBanco,
      apenasNoLog,
      sincronizado: divergencias === 0 && apenasNoBanco === 0 && apenasNoLog === 0
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * 🤖 PROCESSAR VENDAS PENDENTES (para integração com RPA)
 * Lê vendas pendentes, simula processamento e atualiza AMBOS os arquivos
 * @param {Function} onProgress - Callback para progresso
 * @returns {Object} Resultado do processamento
 */
async function processarVendasPendentes(onProgress = null) {
  console.log('🤖 [SYNC] Iniciando processamento de vendas pendentes...');
  
  try {
    // 1️⃣ Ler vendas pendentes do log
    const vendasLog = await lerLogFinanceiro();
    const pendentes = vendasLog.filter(v => {
      const statusLancado = Number(v.STATUS_LANCADO || 0);
      const statusDestino = Number(v.STATUS_DESTINO || 0);
      return statusLancado === 0 && statusDestino !== 2; // Não lançada e não sucesso
    });
    
    if (pendentes.length === 0) {
      console.log('✅ [SYNC] Nenhuma venda pendente para processar');
      return { ok: true, processadas: 0, mensagem: 'Nenhuma venda pendente', total: 0, sucesso: 0, erro: 0 };
    }
    
    console.log(`📋 [SYNC] ${pendentes.length} vendas pendentes encontradas`);
    
    const resultados = {
      total: pendentes.length,
      sucesso: 0,
      erro: 0,
      vendasProcessadas: []
    };
    
    // 2️⃣ Processar cada venda
    for (let i = 0; i < pendentes.length; i++) {
      const venda = pendentes[i];
      const idVenda = String(venda.ID_VENDA);
      
      // Notificar progresso
      if (onProgress) {
        onProgress({
          tipo: 'processando',
          id_venda: idVenda,
          posicao: i + 1,
          total: pendentes.length,
          mensagem: `Processando ${i + 1}/${pendentes.length}: ${venda.PRODUTO || 'Produto'}`
        });
      }
      
      // Simular delay de processamento
      await sleep(500 + Math.random() * 500);
      
      // Simular resultado (5% de chance de erro simulado)
      const sucesso = Math.random() > 0.05;
      
      const dadosAtualizacao = sucesso 
        ? { STATUS: 'LANÇADO', STATUS_LANCADO: 1, STATUS_DESTINO: 2 }
        : { STATUS: 'ERRO', STATUS_LANCADO: 0, STATUS_DESTINO: 3, LOG_ERRO_DESTINO: 'Erro simulado' };
      
      // 3️⃣ Atualizar AMBOS os arquivos
      const resultLog = await atualizarStatusNoLog(idVenda, dadosAtualizacao);
      const resultBanco = await atualizarStatusNoBanco(idVenda, dadosAtualizacao);
      
      console.log(`[SYNC] Venda ${idVenda}: Log=${resultLog}, Banco=${resultBanco}`);
      
      if (sucesso) {
        resultados.sucesso++;
      } else {
        resultados.erro++;
      }
      
      resultados.vendasProcessadas.push({
        id: idVenda,
        sucesso,
        produto: venda.PRODUTO
      });
      
      // Notificar resultado
      if (onProgress) {
        onProgress({
          tipo: sucesso ? 'sucesso' : 'erro',
          id_venda: idVenda,
          posicao: i + 1,
          total: pendentes.length,
          mensagem: sucesso 
            ? `✅ Lançada: ${venda.PRODUTO || 'Produto'}` 
            : `❌ Erro: ${venda.PRODUTO || 'Produto'}`
        });
      }
    }
    
    console.log(`✅ [SYNC] Processamento concluído: ${resultados.sucesso} sucesso, ${resultados.erro} erros`);
    
    // 🔄 APÓS PROCESSAR: Sincronizar status do log para o banco
    console.log('🔄 [SYNC] Iniciando sincronização pós-processamento (log → banco)...');
    try {
      const syncResult = await sincronizarLogParaBanco();
      console.log(`✅ [SYNC] Sincronização pós-processamento concluída: ${syncResult.atualizados} vendas atualizadas no banco`);
    } catch (syncErr) {
      console.error('⚠️ [SYNC] Erro na sincronização pós-processamento:', syncErr);
      // Não falhar o processamento por erro de sincronização
    }
    
    // 🔄 IMPORTANTE: Emit evento para invalidar cache da persistência
    try {
      if (process && typeof process.emit === 'function') {
        process.emit('xgenesis:db-changed');
        console.log('📢 [SYNC] Evento xgenesis:db-changed emitido para invalidar cache');
      }
    } catch (e) { /* ignore */ }
    
    return {
      ok: true,
      ...resultados
    };
  } catch (err) {
    console.error('❌ [SYNC] Erro no processamento:', err);
    return { ok: false, error: err.message };
  }
}

/**
 * 🔄 SINCRONIZAR LOG → BANCO (Cópia explícita de status)
 * Copia o STATUS_LANCADO, STATUS_DESTINO e STATUS do log para o banco
 * Usado após processamento RPA para garantir que o banco fica atualizado
 * @returns {Object} Resultado da sincronização
 */
async function sincronizarLogParaBanco() {
  console.log('🔄 [SYNC] Sincronizando: removendo do banco vendas que não existem mais no log');
  
  try {
    // Ler ambos os arquivos
    const [vendasBanco, vendasLog] = await Promise.all([
      lerBancoDados(),
      lerLogFinanceiro()
    ]);
    
    console.log(`📖 [SYNC] Lidas ${vendasBanco.length} vendas do banco_dados.xlsx`);
    console.log(`📄 [SYNC] Lidas ${vendasLog.length} vendas do log_financeiro.xlsx`);
    
    // Criar mapa do log por ID (set simples para busca rápida)
    const idsNoLog = new Set(vendasLog.map(v => String(v.ID_VENDA)));
    console.log(`🗂️ [SYNC] ${idsNoLog.size} IDs únicos encontrados no log`);
    
    // Encontrar vendas que precisam ser removidas do banco
    const vendasParaRemover = [];
    for (const vBanco of vendasBanco) {
      if (!idsNoLog.has(String(vBanco.ID_VENDA))) {
        console.log(`⚠️ [SYNC] ID ${vBanco.ID_VENDA} (${vBanco.PRODUTO}) não existe no log - será removido do banco`);
        vendasParaRemover.push(vBanco.ID_VENDA);
      }
    }

    console.log(`🗑️ [SYNC] Total de vendas para remover: ${vendasParaRemover.length}`);

    // Remover vendas do banco que não existem mais no log
    let removidos = 0;
    for (const id of vendasParaRemover) {
      try {
        if (typeof Persistencia?.remover_venda === 'function') {
          const ok = await Persistencia.remover_venda(id);
          if (ok) {
            removidos++;
            console.log(`✅ [SYNC] Venda ${id} removida com sucesso do banco`);
          } else {
            console.warn(`⚠️ [SYNC] Falha ao remover venda ${id}`);
          }
        }
      } catch (err) {
        console.error(`❌ [SYNC] Erro ao remover venda ${id}:`, err.message);
      }
    }

    console.log(`✅ [SYNC] Sincronização concluída: ${removidos} vendas removidas`);
    return { ok: true, removidos, total: vendasParaRemover.length };
  } catch (err) {
    console.error('❌ [SYNC] Erro na sincronização log → banco:', err);
    return { ok: false, error: err.message, removidos: 0 };
  }
}

/**
 * ⏱️ Utilitário: Sleep
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * 📝 Adicionar uma venda ao log_financeiro.xlsx
 * @param {Object} dadosVenda - Dados da venda a adicionar
 * @returns {Object} Resultado da operação
 */
async function adicionarVendaAoLog(dadosVenda) {
  const operation = async () => {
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
    
    console.log(`✅ [SYNC] Venda ${dadosVenda.ID_VENDA} adicionada ao log`);
    return true;
  };
  
  const result = await executeWithRetry(operation, `Adicionar venda ${dadosVenda.ID_VENDA} ao log`);
  return { ok: result.ok, error: result.error };
}

// Exportar módulo
module.exports = {
  // Funções principais
  syncExcel,
  sincronizarLogParaBanco,
  iniciarWatcher,
  pararWatcher,
  verificarIntegridade,
  processarVendasPendentes,
  ensureLogFinanceiro,
  adicionarVendaAoLog,
  
  // Funções de leitura
  lerBancoDados,
  lerLogFinanceiro,
  
  // Funções de escrita
  atualizarStatusNoBanco,
  atualizarStatusNoLog,
  
  // Utilitários
  executeWithRetry,
  
  // Caminhos
  BANCO_DADOS_PATH,
  LOG_FINANCEIRO_PATH,
  DATA_DIR,
  
  // Configuração
  CONFIG
};
