// Expor função global para enviar logs de debug ao main.js
const { contextBridge, ipcRenderer } = require('electron');

// LOG IMEDIATO - antes de qualquer outra coisa
console.log('[PRELOAD] Preload.js carregado!');

// Interceptar todos os console.log/warn/error
const originalLog = console.log;
const originalWarn = console.warn;
const originalError = console.error;

console.log = (...args) => {
  originalLog(...args);
  try {
    const msg = args.map(arg => 
      typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
    ).join(' ');
    ipcRenderer.send('debug-log', `[LOG] ${msg}`);
  } catch (e) {
    // ignore
  }
};

console.warn = (...args) => {
  originalWarn(...args);
  try {
    const msg = args.map(arg => 
      typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
    ).join(' ');
    ipcRenderer.send('debug-log', `[WARN] ${msg}`);
  } catch (e) {
    // ignore
  }
};

console.error = (...args) => {
  originalError(...args);
  try {
    const msg = args.map(arg => 
      typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
    ).join(' ');
    ipcRenderer.send('debug-log', `[ERROR] ${msg}`);
  } catch (e) {
    // ignore
  }
};

contextBridge.exposeInMainWorld('debugLogToTerminal', (info) => {
  ipcRenderer.send('debug-log', JSON.stringify(info));
});

contextBridge.exposeInMainWorld('ipcRenderer', ipcRenderer);

contextBridge.exposeInMainWorld('api', {
  verifyLogin: (params) => ipcRenderer.invoke('rpa:verify-login', params),
  simulateProcess: (params) => ipcRenderer.invoke('rpa:simulate', params)
});

// Additional persistence and simulator APIs
contextBridge.exposeInMainWorld('persistencia', {
  listarProdutos: () => ipcRenderer.invoke('persistencia:listar-produtos'),
  listarCategorias: () => ipcRenderer.invoke('persistencia:listar-categorias'),
  obterResumoVendas: () => ipcRenderer.invoke('persistencia:resumo-vendas'),
  atualizarIconesCategorias: (map) => ipcRenderer.invoke('persistencia:atualizar-icones', map),
  listarVendasRecentes: (limit) => ipcRenderer.invoke('persistencia:listar-vendas-recentes', limit),
  sincronizarLote: (limite) => ipcRenderer.invoke('persistencia:sincronizar-lote', limite),
  registrarVenda: (vendaDados) => ipcRenderer.invoke('persistencia:registrar-venda', vendaDados),
  removerVenda: (id_venda) => ipcRenderer.invoke('persistencia:remover-venda', id_venda),
  exportarVendasParaExcel: (vendas) => ipcRenderer.invoke('persistencia:exportar-vendas-excel', vendas),
  inserirCategoria: (categoria) => ipcRenderer.invoke('persistencia:inserir-categoria', categoria)
  ,editarCategoria: (categoria) => ipcRenderer.invoke('persistencia:editar-categoria', categoria)
  ,removerCategoria: (id_categoria) => ipcRenderer.invoke('persistencia:remover-categoria', id_categoria)
  ,inserirProduto: (produto) => ipcRenderer.invoke('persistencia:inserir-produto', produto)
  ,editarProduto: (produto) => ipcRenderer.invoke('persistencia:editar-produto', produto)
  ,removerProduto: (id_produto) => ipcRenderer.invoke('persistencia:remover-produto', id_produto)
});

// 🔄 Handlers de sincronização bidirecional (ATUALIZADO)
contextBridge.exposeInMainWorld('sincronizacao', {
  verificarIntegridade: () => ipcRenderer.invoke('sincronizacao:verificar-integridade'),
  sincronizarCompleto: () => ipcRenderer.invoke('sincronizacao:sincronizar-completo'),
  sincronizarDelecoes: (idVendas) => ipcRenderer.invoke('sincronizacao:sincronizar-delecoes', idVendas),
  forcarSync: () => ipcRenderer.invoke('sincronizacao:forcar-sync'),
  statusWatcher: () => ipcRenderer.invoke('sincronizacao:status-watcher')
});

contextBridge.exposeInMainWorld('upload', {
  productImage: (fileName, fileData) => ipcRenderer.invoke('upload:product-image', { fileName, fileData }),
  categoryImage: (fileName, fileData) => ipcRenderer.invoke('upload:category-image', { fileName, fileData })
});

contextBridge.exposeInMainWorld('simulador', {
  run: (args) => ipcRenderer.invoke('simulador:run', args)
});

contextBridge.exposeInMainWorld('electronAPI', {
  on: (channel, callback) => ipcRenderer.on(channel, (event, ...args) => callback(...args)),
  removeListener: (channel, callback) => ipcRenderer.removeListener(channel, callback),
  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel)
});
