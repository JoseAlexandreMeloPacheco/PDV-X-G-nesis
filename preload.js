const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  verifyLogin: (params) => ipcRenderer.invoke('rpa:verify-login', params),
  simulateProcess: (params) => ipcRenderer.invoke('rpa:simulate', params)
});

// Additional persistence and simulator APIs
contextBridge.exposeInMainWorld('persistencia', {
  listarProdutos: () => ipcRenderer.invoke('persistencia:listar-produtos'),
  registrarVenda: (vendaDados) => ipcRenderer.invoke('persistencia:registrar-venda', vendaDados),
  listarVendasRecentes: (limit) => ipcRenderer.invoke('persistencia:listar-vendas-recentes', limit),
  sincronizarLote: (limite) => ipcRenderer.invoke('persistencia:sincronizar-lote', limite)
});

contextBridge.exposeInMainWorld('simulador', {
  run: (opts) => ipcRenderer.invoke('simulador:run', opts)
});
