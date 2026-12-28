const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// Definir diretório de dados
// Em desenvolvimento: usa a pasta 'dados' relativa à aplicação
// Em produção: usa pasta gravável do usuário (userData)
const isDev = process.env.NODE_ENV === 'development';
const appPath = app.getAppPath();

// Não forçar override por padrão — permita que quem empacotar defina `FORCE_PROJECT_DATA` se desejar

// Construir caminho da pasta 'dados'
// Comportamento desejado:
// - Em desenvolvimento (não empacotado): usar a pasta 'dados' no diretório do projeto
// - Em produção (app empacotado): usar a pasta 'dados' ao lado do executável (instalação)
// Permitir override via variável de ambiente `FORCE_PROJECT_DATA=1` para forçar uso da pasta do projeto
const projectDataDir = path.join(appPath, 'dados');
let exeDataDir = null;
try { exeDataDir = path.join(path.dirname(app.getPath('exe')), 'dados'); } catch (e) { /* ignore */ }

const dadosDir = (process.env.FORCE_PROJECT_DATA === '1')
  ? projectDataDir
  : (app.isPackaged && exeDataDir ? exeDataDir : projectDataDir);

console.log('   FORCE_PROJECT_DATA:', process.env.FORCE_PROJECT_DATA || 'unset');

console.log('🔧 Configuração da aplicação:');
console.log('   App Path:', appPath);
console.log('   Dados Dir:', dadosDir);
console.log('   Modo:', isDev ? 'DESENVOLVIMENTO' : 'PRODUÇÃO');

// DEFINIR DATA_DIR ANTES DE CARREGAR OS MÓDULOS!
process.env.DATA_DIR = dadosDir;

// Definir DATA_DIR explicitamente antes de seu uso
const DATA_DIR = process.env.DATA_DIR;

// Garantir que o diretório existe ANTES de criar logStream
if (!fs.existsSync(dadosDir)) {
  fs.mkdirSync(dadosDir, { recursive: true });
}

// Arquivo de log
const logFile = path.join(dadosDir, 'console.log');
const logStream = fs.createWriteStream(logFile, { flags: 'a' });

// Canal para receber logs de debug do renderer e imprimir no terminal do VS Code
ipcMain.on('debug-log', (event, msg) => {
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] [RENDERER DEBUG] ${msg}\n`;
  console.log(logEntry.trim());
  logStream.write(logEntry);
});

// 🔄 O watcher será configurado APÓS a janela ser criada
// para permitir notificações IPC para o renderer
const rpa = require('./src/rpa');
const Persistencia = require('./src/persistencia');
const SimuladorClass = require('./src/rpa/simulador');
const ExcelJS = require('exceljs');
const Sincronizacao = require('./src/sincronizacao');

// Adicionar chokidar para monitorar alterações no log_financeiro.xlsx
const chokidar = require('chokidar');

// Caminho do arquivo Excel (definido ANTES de usar)
const excelPath = path.join(dadosDir, 'log_financeiro.xlsx');

// Variável global para instância do simulador (será inicializado depois)
let simuladorInstance = null;
let mainWindow = null;

// Garante que o diretório de dados e arquivo Excel existam ao iniciar o app
async function ensureDataDirAndFiles() {
  try {
    if (!fs.existsSync(dadosDir)) {
      fs.mkdirSync(dadosDir, { recursive: true });
      console.log('📁 Diretório de dados criado:', dadosDir);
    }
    
    // Aguardar inicialização da persistência Excel
    await Persistencia.ready;
    console.log('✅ Sistema de persistência Excel inicializado com sucesso');
    
    // Criar instância do simulador
    simuladorInstance = new SimuladorClass(excelPath);
    console.log('[BOT] Simulador inicializado com sucesso');
    
    return true;
  } catch (err) {
    console.error('[ERROR] Erro ao inicializar diretórios e arquivos:', err);
    throw err;
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    titleBarOverlay: {
      color: '#6366f1',
      symbolColor: 'white'
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow = win;
  // Abrir DevTools automaticamente ao iniciar
  win.webContents.openDevTools();
}

app.whenReady().then(async () => {
  try {
    // Inicializar diretórios, Excel e banco de dados ANTES de criar a janela
    await ensureDataDirAndFiles();
    
    // 🔧 Garantir que log_financeiro.xlsx existe
    await Sincronizacao.ensureLogFinanceiro();
    
    createWindow();

    // Encaminhar evento global de alteração do DB para todas as janelas renderer
    process.on('xgenesis:db-changed', () => {
      try {
        const wins = BrowserWindow.getAllWindows();
        console.log('📣 xgenesis:db-changed detected — forwarding to renderers');
        wins.forEach(w => {
          try { w.webContents.send('persistencia:db-changed'); } catch (e) { /* ignore */ }
        });
      } catch (e) {
        console.warn('Erro ao encaminhar evento xgenesis:db-changed para renderers', e);
      }
    });

    // 🔄 INICIAR WATCHER DE SINCRONIZAÇÃO BIDIRECIONAL
    // Monitora banco_dados.xlsx e log_financeiro.xlsx
    try {
      Sincronizacao.iniciarWatcher(async (evento) => {
        console.log('📁 [SYNC WATCHER] Evento detectado:', evento.arquivo);
        // Notificar todos os renderers sobre a mudança
        BrowserWindow.getAllWindows().forEach(win => {
          try {
            win.webContents.send('banco-atualizado');
            win.webContents.send('persistencia:db-changed');
            win.webContents.send('sincronizacao:arquivo-alterado', {
              arquivo: evento.arquivo,
              origem: evento.origem,
              timestamp: evento.timestamp
            });
          } catch (e) { /* ignore */ }
        });
      });
      console.log('✅ [MAIN] Watcher de sincronização bidirecional iniciado');
    } catch (e) {
      console.warn('⚠️ [MAIN] Não foi possível iniciar watcher de sincronização:', e);
    }

    // Watcher dedicado para log_financeiro.xlsx (detecta alterações manuais no Excel)
    let watcherDebounce = null;
    try {
      const logFinanceiroPath = path.join(dadosDir, 'log_financeiro.xlsx');
      chokidar.watch(logFinanceiroPath, { ignoreInitial: true }).on('all', async (event, pathChanged) => {
        // Debounce para evitar múltiplas notificações quando o Excel salva
        if (watcherDebounce) {
          clearTimeout(watcherDebounce);
        }
        
        watcherDebounce = setTimeout(async () => {
          console.log(`👀 [LOG WATCHER] Alteração detectada no log_financeiro.xlsx (${event})`);
          
          // Aguardar para garantir que o arquivo foi completamente salvo pelo Excel
          await new Promise(resolve => setTimeout(resolve, 1500));
          
          // Sincronizar banco de dados a partir do log_financeiro.xlsx
          try {
            const resultado = await Sincronizacao.sincronizarLogParaBanco();
            if (resultado.ok && resultado.removidos > 0) {
              console.log(`✅ [LOG WATCHER] ${resultado.removidos} venda(s) removida(s) do banco`);
              
              // Notificar frontend APENAS se houve alterações
              BrowserWindow.getAllWindows().forEach(win => {
                try {
                  win.webContents.send('banco-atualizado');
                } catch (e) { /* ignore */ }
              });
            }
          } catch (syncErr) {
            console.error('❌ [LOG WATCHER] Erro:', syncErr);
          }
          
          watcherDebounce = null;
        }, 2000); // Aguardar 2 segundos para agrupar eventos
      });
      console.log('✅ [MAIN] Watcher iniciado para log_financeiro.xlsx');
    } catch (e) {
      console.warn('⚠️ [MAIN] Erro ao iniciar watcher:', e);
    }

    // 🔄 SINCRONIZAÇÃO PERIÓDICA - A CADA 30 SEGUNDOS (reduzido para evitar piscar)
    // Remove do banco_dados.xlsx vendas que não existem mais no log_financeiro.xlsx
    let syncBusy = false;
    setInterval(async () => {
      if (syncBusy) return; // Evitar execuções concorrentes
      syncBusy = true;
      try {
        const resultado = await Sincronizacao.sincronizarLogParaBanco();
        
        if (resultado.ok && resultado.removidos > 0) {
          console.log(`✅ [SYNC] ${resultado.removidos} venda(s) removida(s) automaticamente`);
          
          // Notificar frontend para recarregar (apenas quando há mudanças reais)
          BrowserWindow.getAllWindows().forEach(win => {
            try {
              win.webContents.send('banco-atualizado');
            } catch (e) { /* ignore */ }
          });
        }
        // Se não houve mudanças, não notifica (evita piscar a tela)
      } catch (err) {
        // Silencioso para não poluir logs
      } finally {
        syncBusy = false;
      }
    }, 30000); // 30 segundos (antes era 10s)
    console.log('✅ [MAIN] Sincronização periódica iniciada (a cada 30 segundos)');

    // Funções auxiliares para processamento automático
    async function getVendasPendentes() {
      try {
        // 📊 OBTER VENDAS PENDENTES EXCLUSIVAMENTE DO LOG_FINANCEIRO.XLSX
        const LogFinanceiro = require('./src/log');
        const vendasPendentes = await LogFinanceiro.lerVendasPendentes();
        
        console.log(`📋 [MAIN] ${vendasPendentes.length} vendas pendentes encontradas no log`);
        
        return { 
          ok: true, 
          vendas: vendasPendentes.map(v => ({
            id_venda: v.ID_VENDA,
            categoria: v.CATEGORIA,
            produto: v.PRODUTO,
            quantidade: v.QUANTIDADE,
            valor_unitario: v.VALOR_UNITARIO,
            valor_total: v.VALOR_TOTAL,
            data_hora: v.DATA_HORA,
            status: v.STATUS,
            observacoes: v.OBSERVACOES,
            source: 'log_financeiro'
          })), 
          total: vendasPendentes.length 
        };
      } catch (e) {
        console.error('❌ [MAIN] Erro ao obter vendas pendentes:', e);
        return { ok: false, error: String(e) };
      }
    }

    async function processarVenda(vendaId, source = 'log_financeiro') {
      try {
        // 🤖 PROCESSAR VENDA AGORA USA APENAS O LOG_FINANCEIRO.XLSX
        const LogFinanceiro = require('./src/log');
        
        // Simular delay de processamento RPA (2 segundos)
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Atualizar status da venda no log
        const atualizado = await LogFinanceiro.marcarComoLancada(vendaId);
        
        if (atualizado) {
          console.log(`✅ [MAIN] Venda ${vendaId} marcada como lançada`);
          
          // Notificar renderers sobre a atualização
          BrowserWindow.getAllWindows().forEach(win => {
            try { win.webContents.send('banco-atualizado'); } catch (e) { /* ignore */ }
          });
          
          return { ok: true };
        } else {
          throw new Error('Venda não encontrada para atualização');
        }
      } catch (e) {
        console.error(`❌ [MAIN] Erro ao processar venda ${vendaId}:`, e);
        return { ok: false, error: String(e) };
      }
    }

    // Verificação automática de vendas pendentes a cada 30 segundos
    setInterval(async () => {
      try {
        console.log('🔄 Verificando vendas pendentes automaticamente...');
        const pendentesResp = await getVendasPendentes();
        if (pendentesResp.ok && pendentesResp.total > 0) {
          console.log(`📋 Encontradas ${pendentesResp.total} vendas pendentes. Iniciando processamento automático...`);
          
          // Processar cada venda pendente
          for (const venda of pendentesResp.vendas) {
            try {
              console.log(`🤖 Processando venda ${venda.id_venda} automaticamente (source: ${venda.source})...`);
              const processResp = await processarVenda(venda.id_venda, venda.source);
              if (processResp.ok) {
                console.log(`✅ Venda ${venda.id_venda} processada com sucesso`);
              } else {
                console.error(`❌ Erro ao processar venda ${venda.id_venda}:`, processResp.error);
              }
            } catch (e) {
              console.error(`❌ Erro inesperado ao processar venda ${venda.id_venda}:`, e);
            }
          }
          
          // Após processar todas, sincronizar
          try {
            const syncResult = await Persistencia.sincronizar_vendas_do_log();
            if (syncResult.ok) {
              console.log(`🔄 Sincronização automática concluída: ${syncResult.imported || 0} vendas sincronizadas`);
              // Notificar renderers
              BrowserWindow.getAllWindows().forEach(win => {
                try { win.webContents.send('banco-atualizado'); } catch (e) { /* ignore */ }
              });
            } else {
              console.error('❌ Erro na sincronização automática:', syncResult.error);
            }
          } catch (syncErr) {
            console.error('❌ Erro na sincronização automática:', syncErr);
          }
        } else {
          console.log('✅ Nenhuma venda pendente encontrada');
        }
      } catch (e) {
        console.error('❌ Erro na verificação automática de vendas pendentes:', e);
      }
    }, 30000); // 30 segundos

    app.on('activate', function () {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  } catch (err) {
    console.error('❌ Erro fatal ao inicializar aplicação:', err);
    app.quit();
  }
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

// Garantir que dados são salvos quando a app é quit
app.on('quit', async function () {
  console.log('✅ Aplicação encerrada');
});

// IPC handlers
ipcMain.handle('rpa:verify-login', async (event, args) => {
  try {
    const result = await rpa.verifyLogin(args);
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

ipcMain.handle('rpa:simulate', async (event, args) => {
  try {
    const result = await rpa.simulateProcess(args);
    return { ok: true, result };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

ipcMain.handle('persistencia:listar-vendas-recentes', async (event, limit = 10) => {
  try {
    const vendas = await Persistencia.obter_vendas_recentes(limit);
    return { ok: true, vendas };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle('persistencia:sincronizar-lote', async (event, limite = 50) => {
  try {
    const result = await Persistencia.sincronizar_vendas_do_log();
    return result;
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle('persistencia:resumo-vendas', async () => {
  try {
    const resumo = await Persistencia.obter_resumo_vendas();
    return { ok: true, resumo };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// ============ IPC Handlers para Status ============

/**
 * Obter status da persistência
 */
ipcMain.handle('sincronizacao:status', async (event) => {
  try {
    return {
      ok: true,
      status: 'ativo',
      excelPath,
      excelExiste: fs.existsSync(excelPath)
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
});

// Simulador - executar processamento de Excel (usa a instância criada)
// 🔄 REESCRITO: Agora usa módulo de sincronização para atualizar AMBOS os arquivos
ipcMain.handle('simulador:run', async (event, args) => {
  try {
    console.log('🤖 [MAIN] Iniciando processamento RPA via módulo de sincronização...');
    
    // Criar callback para notificar renderer em tempo real durante processamento
    const onVendaProcessando = (progress) => {
      BrowserWindow.getAllWindows().forEach(win => {
        try { 
          win.webContents.send('rpa:venda-processando', progress); 
        } catch (e) { 
          console.error('Erro ao enviar evento rpa:venda-processando:', e);
        }
      });
    };

    // 🔄 USAR NOVO MÓDULO DE SINCRONIZAÇÃO
    // Processa vendas pendentes e atualiza AMBOS os arquivos (banco + log)
    const resultado = await Sincronizacao.processarVendasPendentes(onVendaProcessando);
    
    if (!resultado.ok) {
      throw new Error(resultado.error || 'Erro no processamento');
    }
    
    // 🔄 Invalidar cache ANTES de notificar renderers
    try {
      if (Persistencia && Persistencia.invalidarCache) {
        Persistencia.invalidarCache();
        console.log('✅ [MAIN] Cache de persistência invalidado após RPA');
      }
    } catch (e) {
      console.warn('⚠️ [MAIN] Erro ao invalidar cache:', e);
    }
    
    // Notificar renderers sobre a atualização finalizada
    BrowserWindow.getAllWindows().forEach(win => {
      try { 
        win.webContents.send('banco-atualizado'); 
        win.webContents.send('persistencia:db-changed');
        win.webContents.send('rpa:processamento-concluido', resultado);
      } catch (e) { /* ignore */ }
    });
    
    console.log(`✅ [MAIN] RPA concluído: ${resultado.sucesso} sucesso, ${resultado.erro} erros`);
    
    return { 
      ok: true, 
      rel: {
        total: resultado.total,
        sucesso: resultado.sucesso,
        erro: resultado.erro,
        vendasProcessadas: resultado.vendasProcessadas
      }
    };
  } catch (e) {
    console.error('❌ [MAIN] Erro ao executar RPA:', e);
    return { ok: false, error: String(e) };
  }
});

// Restaurando manipulação de IPC para listar produtos e categorias
ipcMain.handle('persistencia:listar-produtos', async () => {
  try {
    const produtos = await Persistencia.listar_produtos();
    return { ok: true, produtos };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});
  
    ipcMain.handle('persistencia:atualizar-icones', async (event, map) => {
      try { const res = await Persistencia.atualizar_icones_categorias(map); return { ok: !!res }; } catch (e) { return { ok: false, error: String(e) }; }
    });

ipcMain.handle('persistencia:listar-categorias', async () => {
  try {
    const cats = await Persistencia.listar_categorias();
    return { ok: true, categorias: cats };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// Categoria
ipcMain.handle('persistencia:inserir-categoria', async (event, categoria) => {
  try {
    const { id_categoria, nome, descricao, icone } = categoria;
    console.log('🔵 [MAIN.JS] Inserindo categoria...');
    console.log('  - ID:', id_categoria);
    console.log('  - Nome:', nome);
    console.log('  - Ícone recebido:', icone);
    console.log('  - Tipo do ícone:', icone && icone.match(/\.(png|jpg|jpeg|svg)$/i) ? 'IMAGEM' : 'EMOJI/TEXTO');
    const ok = await Persistencia.inserir_categoria(id_categoria.trim(), nome.trim(), descricao.trim(), icone);
    console.log('✅ [MAIN.JS] Categoria inserida, retorno:', ok);
    return { ok };
  } catch (e) {
    console.error('❌ [MAIN.JS] Erro ao inserir categoria:', e);
    return { ok: false, error: String(e) };
  }
});
ipcMain.handle('persistencia:editar-categoria', async (event, categoria) => {
  try {
    const { id_categoria, nome, descricao, icone } = categoria;
    console.log('🔵 [MAIN.JS] Editando categoria...');
    console.log('  - ID:', id_categoria);
    console.log('  - Nome:', nome);
    console.log('  - Ícone recebido:', icone);
    console.log('  - Tipo do ícone:', icone && icone.match(/\.(png|jpg|jpeg|svg)$/i) ? 'IMAGEM' : 'EMOJI/TEXTO');
    const ok = await Persistencia.editar_categoria(id_categoria.trim(), nome.trim(), descricao.trim(), icone);
    console.log('✅ [MAIN.JS] Categoria editada, retorno:', ok);
    return { ok };
  } catch (e) {
    console.error('❌ [MAIN.JS] Erro ao editar categoria:', e);
    return { ok: false, error: String(e) };
  }
});
ipcMain.handle('persistencia:remover-categoria', async (event, id_categoria) => {
  try {
    const ok = await Persistencia.remover_categoria(id_categoria);
    return { ok };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// Produto
ipcMain.handle('persistencia:inserir-produto', async (event, produto) => {
  try {
    const { id_produto, id_categoria, nome, valor_fixo, icone } = produto;
    const ok = await Persistencia.inserir_produto(id_produto.trim(), id_categoria.trim(), nome.trim(), valor_fixo, icone);
    return { ok };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});
ipcMain.handle('persistencia:editar-produto', async (event, produto) => {
  try {
    const { id_produto, nome, valor_fixo, icone } = produto;
    const ok = await Persistencia.editar_produto(id_produto.trim(), nome.trim(), valor_fixo, icone);
    return { ok };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});
ipcMain.handle('persistencia:remover-produto', async (event, id_produto) => {
  try {
    const ok = await Persistencia.remover_produto(id_produto);
    return { ok };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle('persistencia:registrar-venda', async (event, vendaDados) => {
  console.log('Evento persistencia:registrar-venda chamado com dados:', vendaDados);
  try {
    const id_venda = await Persistencia.registrar_venda(vendaDados);
    console.log('✅ [MAIN] Venda registrada no banco_dados.xlsx:', id_venda);
    
    try { 
      if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('persistencia:db-changed'); 
      }
    } catch (e) { /* ignore */ }
    
    // 📝 PDV → Gera entrada no log_financeiro.xlsx usando módulo de sincronização
    try {
      const now = new Date();
      const dataHora = now.toISOString().replace('T',' ').substring(0,19);
      
      const dadosLog = {
        ID_VENDA: id_venda,
        CATEGORIA: vendaDados.categoria_nome,
        PRODUTO: vendaDados.id_produto,
        QUANTIDADE: vendaDados.quantidade,
        VALOR_UNITARIO: vendaDados.valor_unitario,
        VALOR_TOTAL: vendaDados.quantidade * vendaDados.valor_unitario,
        DATA_HORA: dataHora,
        STATUS: 'PENDENTE',
        OBSERVACOES: vendaDados.observacoes || '',
        USUARIO: vendaDados.usuario || 'sistema',
        STATUS_DESTINO: 0,
        DATA_SINCRONIZACAO: '',
        LOG_ERRO_DESTINO: '',
        STATUS_LANCADO: 0
      };
      
      // 🔄 Usar módulo de sincronização para adicionar ao log
      const resultLog = await Sincronizacao.adicionarVendaAoLog(dadosLog);
      if (resultLog.ok) {
        console.log('✅ [MAIN] Venda adicionada ao log_financeiro.xlsx:', id_venda);
      } else {
        console.error('❌ [MAIN] Erro ao adicionar venda ao log:', resultLog.error);
      }
    } catch (logErr) {
      console.error('❌ [MAIN] Erro ao adicionar venda ao log:', logErr);
      // Não falhar o registro da venda por erro no log
    }
    
    return { ok: true, id: id_venda };
  } catch (e) {
    console.error('❌ [MAIN] Erro ao registrar venda:', e);
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle('persistencia:remover-venda', async (event, id_venda) => {
  console.log('Evento persistencia:remover-venda chamado com id:', id_venda);
  try {
    const result = await Persistencia.deletar_venda(id_venda);
    if (result.ok) {
      try { if (mainWindow && mainWindow.webContents) mainWindow.webContents.send('persistencia:db-changed'); } catch (e) { /* ignore */ }
      
      // 🔄 SINCRONIZAÇÃO BIDIRECIONAL: Deletar também do log_financeiro.xlsx
      try {
        const LogFinanceiro = require('./src/log');
        const syncResult = await LogFinanceiro.sincronizarDelecoes([id_venda]);
        if (syncResult.ok && syncResult.removidas > 0) {
          console.log(`✅ [MAIN] Venda ${id_venda} removida de AMBOS: banco_dados.xlsx e log_financeiro.xlsx`);
        } else {
          console.warn(`⚠️ [MAIN] Venda ${id_venda} removida do banco, mas não estava no log`);
        }
      } catch (logErr) {
        console.error(`⚠️ [MAIN] Erro ao remover venda ${id_venda} do log (pero banco já foi deletado):`, logErr);
        // Não falhar o retorno, pois o banco já foi deletado com sucesso
      }
      
      return { ok: true };
    } else {
      return { ok: false, error: result.erro || 'Falha ao deletar venda' };
    }
  } catch (e) {
    console.error('Erro ao remover venda:', e);
    return { ok: false, error: String(e) };
  }
});

/**
 * Handler para limpar COMPLETAMENTE o histórico de vendas
 * Remove todas as vendas do banco_dados.xlsx E do log_financeiro.xlsx
 * ⚠️ OPERAÇÃO IRREVERSÍVEL
 */
ipcMain.handle('persistencia:limpar-historico-completo', async (event) => {
  console.log('⚠️ [MAIN] Solicitação de limpeza completa do histórico');
  try {
    // 1️⃣ Limpar banco_dados.xlsx
    console.log('🗑️ [MAIN] Limpando banco_dados.xlsx...');
    const result1 = await Persistencia.limpar_vendas_todas();
    console.log('✅ [MAIN] banco_dados.xlsx limpo:', result1);
    
    // 2️⃣ Limpar log_financeiro.xlsx
    console.log('🗑️ [MAIN] Limpando log_financeiro.xlsx...');
    const LogFinanceiro = require('./src/log');
    const result2 = await LogFinanceiro.limparTodo();
    
    // 3️⃣ Notificar interface
    try { 
      if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('persistencia:db-changed');
      }
    } catch (e) { /* ignore */ }
    
    console.log('✅ [MAIN] Histórico completamente limpo (banco_dados + log_financeiro)');
    return { ok: true, message: 'Histórico completamente limpo' };
  } catch (e) {
    console.error('❌ [MAIN] Erro ao limpar histórico:', e);
    return { ok: false, error: String(e) };
  }
});

/**
 * Handler para limpar APENAS o log_financeiro.xlsx
 * Remove todos os 7 registros históricos do log
 * Mantém banco_dados.xlsx intacto
 */
ipcMain.handle('log:limpar-tudo', async (event) => {
  console.log('🗑️ [MAIN] Solicitação para limpar apenas log_financeiro.xlsx');
  try {
    const LogFinanceiro = require('./src/log');
    const result = await LogFinanceiro.limparTodo();
    
    // Notificar interface
    try { 
      if (mainWindow && mainWindow.webContents) {
        mainWindow.webContents.send('persistencia:db-changed');
      }
    } catch (e) { /* ignore */ }
    
    console.log('✅ [MAIN] log_financeiro.xlsx limpo com sucesso');
    return { ok: true, message: 'Log financeiro limpo' };
  } catch (e) {
    console.error('❌ [MAIN] Erro ao limpar log:', e);
    return { ok: false, error: String(e) };
  }
});

// Handler para upload de imagem de produto
ipcMain.handle('upload:product-image', async (event, { fileName, fileData }) => {
  try {
    const assetsDir = path.join(__dirname, 'renderer', 'assets');
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }
    
    const filePath = path.join(assetsDir, fileName);
    fs.writeFileSync(filePath, Buffer.from(fileData));
    
    return { ok: true, fileName };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// Handler para upload de imagem de categoria
ipcMain.handle('upload:category-image', async (event, { fileName, fileData }) => {
  try {
    const assetsDir = path.join(__dirname, 'renderer', 'assets');
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }
    
    const filePath = path.join(assetsDir, fileName);
    fs.writeFileSync(filePath, Buffer.from(fileData));
    
    return { ok: true, fileName };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// Handler para deletar uma venda
ipcMain.handle('persistencia:deletar-venda', async (event, id_venda) => {
  console.log('Evento persistencia:deletar-venda chamado para:', id_venda);
  try {
    const result = await Persistencia.deletar_venda(id_venda);
    if (result.ok) {
      console.log('Venda deletada com sucesso:', id_venda);
      try { if (mainWindow && mainWindow.webContents) mainWindow.webContents.send('persistencia:db-changed'); } catch (e) { /* ignore */ }
    } else {
      console.error('Erro ao deletar venda:', result.erro);
    }
    return result;
  } catch (e) {
    console.error('Erro inesperado ao deletar venda:', e);
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle('fs:delete-file', async (event, filePath) => {
  try {
    const fullPath = path.join(__dirname, filePath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle('persistencia:exportar-vendas-excel', async (event, vendas) => {
  try {
    const SimuladorClass = require('./src/rpa/simulador');
    const simulador = new SimuladorClass();
    let loaded = await simulador.carregarExcel();
    if (!loaded) {
      const ExcelJS = require('exceljs');
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Log Financeiro');
      const header = ['ID_VENDA','CATEGORIA','PRODUTO','QUANTIDADE','VALOR_UNITARIO','VALOR_TOTAL','DATA_HORA','STATUS','OBSERVACOES','USUARIO','STATUS_DESTINO','DATA_SINCRONIZACAO','LOG_ERRO_DESTINO'];
      ws.addRow(header);
      await wb.xlsx.writeFile(simulador.arquivoExcel);
      loaded = await simulador.carregarExcel();
    }
    const now = new Date();
    const dataHora = now.toISOString().replace('T',' ').substring(0,19);
    simulador.df = simulador.df || [];
    simulador.header = simulador.header || ['ID_VENDA','CATEGORIA','PRODUTO','QUANTIDADE','VALOR_UNITARIO','VALOR_TOTAL','DATA_HORA','STATUS','OBSERVACOES','USUARIO','STATUS_DESTINO','DATA_SINCRONIZACAO','LOG_ERRO_DESTINO'];
    for (const venda of vendas) {
      // Evita duplicidade: só adiciona se não existir ID_VENDA igual
      if (!simulador.df.find(r => r.ID_VENDA === venda.id_venda)) {
        simulador.df.push({
          'ID_VENDA': venda.id_venda,
          'CATEGORIA': venda.id_categoria,
          'PRODUTO': venda.id_produto,
          'QUANTIDADE': venda.quantidade,
          'VALOR_UNITARIO': venda.valor_unitario,
          'VALOR_TOTAL': venda.quantidade * venda.valor_unitario,
          'DATA_HORA': dataHora,
          'STATUS': 'registrada',
          'OBSERVACOES': venda.observacoes || '',
          'USUARIO': venda.usuario || 'sistema',
          'STATUS_DESTINO': 0,
          'DATA_SINCRONIZACAO': '',
          'LOG_ERRO_DESTINO': ''
        });
      }
    }
    await simulador.salvarExcel();
    return { ok: true };
  } catch (e) {
    console.error('Erro ao exportar vendas para Excel:', e);
    return { ok: false, error: String(e) };
  }
});

// ============================================
// HANDLERS DE RPA - SINCRONIZAÇÃO AUTOMÁTICA
// ============================================

/**
 * Obtém vendas pendentes (não lançadas) do Excel
 */
ipcMain.handle('rpa:obter-vendas-pendentes', async () => {
  try {
    if (!fs.existsSync(excelPath)) {
      return { ok: true, vendas: [], total: 0 };
    }

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(excelPath);
    const ws = wb.getWorksheet('Log Financeiro');

    if (!ws) {
      return { ok: true, vendas: [], total: 0 };
    }

    const header = [];
    const vendasPendentes = [];
    
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell((cell) => header.push(cell.value));
      } else {
        const venda = {};
        row.eachCell((cell, colNumber) => {
          const key = header[colNumber - 1];
          if (key) venda[key] = cell.value;
        });

        // Verificar se venda está pendente (STATUS_LANCADO = 0 ou vazio)
        const statusLancado = venda.STATUS_LANCADO || 0;
        if (statusLancado == 0 && venda.ID_VENDA) {
          vendasPendentes.push({
            id_venda: venda.ID_VENDA,
            categoria: venda.CATEGORIA,
            produto: venda.PRODUTO,
            quantidade: venda.QUANTIDADE,
            valor_unitario: venda.VALOR_UNITARIO,
            valor_total: venda.VALOR_TOTAL,
            data_hora: venda.DATA_HORA,
            status: venda.STATUS,
            observacoes: venda.OBSERVACOES
          });
        }
      }
    });

    console.log(`📋 ${vendasPendentes.length} vendas pendentes encontradas`);
    return { ok: true, vendas: vendasPendentes, total: vendasPendentes.length };
  } catch (e) {
    console.error('❌ Erro ao obter vendas pendentes:', e);
    return { ok: false, error: String(e) };
  }
});

/**
 * Processa uma venda (simula RPA com delay)
 */
ipcMain.handle('rpa:processar-venda', async (event, vendaId) => {
  try {
    console.log(`🤖 Processando venda ${vendaId}...`);
    
    // Simular delay de processamento RPA (2 segundos)
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Atualizar status no Excel
    if (!fs.existsSync(excelPath)) {
      throw new Error('Arquivo Excel não encontrado');
    }

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(excelPath);
    const ws = wb.getWorksheet('Log Financeiro');

    if (!ws) {
      throw new Error('Planilha Log Financeiro não encontrada');
    }

    const header = [];
    let rowIndex = -1;
    let vendaAtualizada = false;
    let vendaData = null;

    // Ensure required columns exist
    const requiredColumns = ['STATUS_LANCADO', 'STATUS_DESTINO', 'DATA_SINCRONIZACAO'];
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell((cell) => header.push(cell.value));
      }
    });

    // Add missing columns
    for (const col of requiredColumns) {
      if (!header.includes(col)) {
        header.push(col);
        ws.getRow(1).getCell(header.length).value = col;
      }
    }

    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return; // Skip header

      const idVendaCol = header.indexOf('ID_VENDA') + 1;
      const statusLancadoCol = header.indexOf('STATUS_LANCADO') + 1;
      const statusDestinoCol = header.indexOf('STATUS_DESTINO') + 1;
      const dataSincCol = header.indexOf('DATA_SINCRONIZACAO') + 1;

      if (row.getCell(idVendaCol).value == vendaId) {
        rowIndex = rowNumber;
        row.getCell(statusLancadoCol).value = 1;
        row.getCell(statusDestinoCol).value = 1;
        row.getCell(dataSincCol).value = new Date().toISOString();
        vendaAtualizada = true;
        
        // Capturar dados da venda para atualizar no banco
        vendaData = {};
        header.forEach((col, idx) => {
          vendaData[col] = row.getCell(idx + 1).value;
        });
      }
    });

    if (vendaAtualizada) {
      await wb.xlsx.writeFile(excelPath);
      console.log(`✅ Venda ${vendaId} marcada como lançada no Excel`);
      
      // A venda foi atualizada no Excel, única fonte de dados

      return { ok: true, processada: true };
    } else {
      console.warn(`⚠️ Venda ${vendaId} não encontrada no Excel`);
      return { ok: true, processada: false };
    }
  } catch (e) {
    console.error(`❌ Erro ao processar venda ${vendaId}:`, e);
    return { ok: false, error: String(e) };
  }
});

// ============================================
// HANDLERS PARA SINCRONIZAÇÃO BIDIRECIONAL
// ============================================

/**
 * � Sincroniza explicitamente o status do log_financeiro para o banco_dados
 * Cópia forte de STATUS_LANCADO, STATUS_DESTINO, etc.
 */
ipcMain.handle('sincronizacao:sincronizar-log-para-banco', async (event) => {
  try {
    console.log('🔄 [MAIN] Sincronização explícita: log_financeiro → banco_dados');
    
    // Invalidar cache
    try {
      if (Persistencia && Persistencia.invalidarCache) {
        Persistencia.invalidarCache();
      }
    } catch (e) {
      console.warn('⚠️ [MAIN] Erro ao invalidar cache:', e);
    }
    
    // Executar sincronização log → banco
          const resultado = await Sincronizacao.sincronizarLogParaBanco();
          // Forçar invalidação do cache após sincronização do log financeiro
          if (Persistencia && Persistencia.invalidarCache) {
            Persistencia.invalidarCache();
          }
    
    // Notificar renderers
    if (resultado.ok && resultado.atualizados > 0) {
      BrowserWindow.getAllWindows().forEach(win => {
        try {
          win.webContents.send('banco-atualizado');
          win.webContents.send('persistencia:db-changed');
        } catch (e) { /* ignore */ }
      });
      
      console.log(`✅ [MAIN] Sincronização concluída: ${resultado.atualizados} vendas atualizadas no banco`);
    }
    
    return { ok: resultado.ok, atualizados: resultado.atualizados, error: resultado.error };
  } catch (e) {
    console.error('❌ [MAIN] Erro na sincronização:', e);
    return { ok: false, error: String(e) };
  }
});

/**
 * �🔍 Verifica a integridade entre banco_dados e log_financeiro
 * Usa o novo módulo de sincronização
 */
ipcMain.handle('sincronizacao:verificar-integridade', async (event) => {
  try {
    const resultado = await Sincronizacao.verificarIntegridade();
    return { ok: true, integridade: resultado };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

/**
 * 🔄 Sincroniza completamente os dois arquivos
 * Usa o novo módulo de sincronização bidirecional
 */
ipcMain.handle('sincronizacao:sincronizar-completo', async (event) => {
  try {
    console.log('🔄 [MAIN] Iniciando sincronização completa via handler...');
    const resultado = await Sincronizacao.syncExcel();
    
    // Notificar renderer sobre a sincronização
    try {
      BrowserWindow.getAllWindows().forEach(win => {
        win.webContents.send('persistencia:db-changed');
        win.webContents.send('banco-atualizado');
      });
    } catch (e) { /* ignore */ }
    
    return { ok: resultado.ok, resultado };
  } catch (e) {
    console.error('❌ [MAIN] Erro na sincronização completa:', e);
    return { ok: false, error: String(e) };
  }
});

/**
 * Sincroniza deletions do banco para o log
 * Remove vendas específicas do log
 */
ipcMain.handle('sincronizacao:sincronizar-delecoes', async (event, idVendas = []) => {
  try {
    if (!Array.isArray(idVendas) || idVendas.length === 0) {
      return { ok: true, removidas: 0, mensagem: 'Nenhuma venda para sincronizar' };
    }
    
    const LogFinanceiro = require('./src/log');
    const resultado = await LogFinanceiro.sincronizarDelecoes(idVendas);
    
    if (resultado.ok) {
      try {
        BrowserWindow.getAllWindows().forEach(win => {
          win.webContents.send('persistencia:db-changed');
        });
      } catch (e) { /* ignore */ }
    }
    
    return resultado;
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// 🔄 O monitoramento de arquivos agora é feito pelo módulo Sincronizacao
// Não precisa mais de watchers manuais aqui

ipcMain.handle('sincronizacao:forcar-sync', async (event) => {
  try {
    console.log('🔄 [MAIN] Forçando sincronização manual (log → banco)...');
    
    // 1️⃣ Invalidar cache da persistência
    console.log('🔄 [MAIN] Invalidando cache de persistência...');
    try {
      if (Persistencia && Persistencia.invalidarCache) {
        Persistencia.invalidarCache();
      }
    } catch (e) {
      console.warn('⚠️ [MAIN] Erro ao invalidar cache:', e);
    }
    
    // 2️⃣ Sincronizar EXPLICITAMENTE log → banco (cópia forte de status)
    const resultadoSync = await Sincronizacao.sincronizarLogParaBanco();
    console.log('✅ [MAIN] Sincronização log → banco concluída:', resultadoSync);
    
    // 3️⃣ Executar sincronização bidirecional completa
    const resultado = await Sincronizacao.syncExcel();
    
    // 4️⃣ Notificar renderers
    BrowserWindow.getAllWindows().forEach(win => {
      try {
        win.webContents.send('banco-atualizado');
        win.webContents.send('persistencia:db-changed');
      } catch (e) { /* ignore */ }
    });
    
    return { 
      ok: true, 
      sincronizacao: resultadoSync,
      resultado
    };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// Handler para obter status do watcher
ipcMain.handle('sincronizacao:status-watcher', async (event) => {
  try {
    const integridade = await Sincronizacao.verificarIntegridade();
    return { 
      ok: true, 
      watcherAtivo: true,
      integridade 
    };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

