const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const rpa = require('./src/rpa');
const Persistencia = require('./src/persistencia');
const SimuladorClass = require('./src/rpa/simulador');

// criar instância do simulador compartilhada
const simuladorInstance = new SimuladorClass();

function createWindow() {
  const win = new BrowserWindow({
    width: 900,
    height: 640,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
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

// Persistência - registro de venda
ipcMain.handle('persistencia:registrar-venda', async (event, vendaDados) => {
  try {
    const pers = Persistencia;
    const id = await pers.registrar_venda(vendaDados);
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

ipcMain.handle('persistencia:listar-produtos', async () => {
  try {
    const produtos = await Persistencia.listar_produtos();
    return { ok: true, produtos };
  } catch (e) {
    return { ok: false, error: String(e) };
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
    // chamar sincronizador via script: usar simulador para processar Excel e depois atualizar SQLite
    // aqui apenas expõe método para chamar script de sincronização
    const result = { message: 'sincronizar-lote: chame o simulador ou use API dedicada' };
    return { ok: true, result };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});

// Simulador - executar processamento de Excel (usa a instância criada)
ipcMain.handle('simulador:run', async (event, args) => {
  try {
    const arquivo = args && args.arquivo;
    if (arquivo) simuladorInstance.arquivoExcel = arquivo;

    const loaded = await simuladorInstance.carregarExcel();
    if (!loaded) return { ok: false, error: 'Falha ao carregar Excel' };

    await simuladorInstance.processar_vendas_pendentes();
    await simuladorInstance.salvarExcel();
    const rel = simuladorInstance.obter_relatorio();
    return { ok: true, rel };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
});
