const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'dados');

// Caminho do arquivo Excel único com múltiplas abas
const BANCO_DADOS_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');

// Nomes das abas (worksheets)
const ABA_PRODUTOS = 'Produtos';
const ABA_VENDAS = 'Vendas';
const ABA_HISTORICO = 'Historico';

// Catálogo padrão (seed)
const DEFAULT_CATALOG = {
  missa: {
    nome: 'Missa',
    emoji: '⛪',
    cor: '#8E44AD',
    produtos: [
      { id: 'mis001', nome: 'Intenção de Missa', valor: 0.00, icone: '⛪' },
      { id: 'mis002', nome: 'Oferta', valor: 0.00, icone: '💰' },
      { id: 'mis003', nome: 'Missa Especial', valor: 0.00, icone: '🙏' }
    ]
  },
  artigos_religiosos: {
    nome: 'Art. Religiosos',
    emoji: '📿',
    cor: '#9B59B6',
    produtos: [
      { id: 'art001', nome: 'Terço', valor: 15.00, icone: '💫' },
      { id: 'art002', nome: 'Escapulário', valor: 12.00, icone: '🧿' },
      { id: 'art003', nome: 'Chaveiro', valor: 2.00, icone: '🔑' },
      { id: 'art004', nome: 'Livro', valor: 35.00, icone: '📚' }
    ]
  },
  dizimo: {
    nome: 'Dízimo',
    emoji: '💰',
    cor: '#27AE60',
    produtos: [
      { id: 'diz001', nome: 'Com Cadastro', valor: 0.00, icone: '✅', tipo: 'autorizado' },
      { id: 'diz002', nome: 'Sem Cadastro', valor: 0.00, icone: '🆓', tipo: 'livre' }
    ]
  },
  doacoes: {
    nome: 'Doações',
    emoji: '🎁',
    cor: '#E74C3C',
    produtos: [
      { id: 'doa001', nome: 'Anônima', valor: 0.00, icone: '❤️', tipo: 'livre' },
      { id: 'doa002', nome: 'Com Cadastro', valor: 0.00, icone: '🔧', tipo: 'livre' }
    ]
  },
  batismo: {
    nome: 'Batismo',
    emoji: '💧',
    cor: '#3498DB',
    produtos: [
      { id: 'bat001', nome: 'Vela', valor: 8.00, icone: '🕯️' },
      { id: 'bat002', nome: 'Lembrança de Batismo', valor: 5.00, icone: '🎁' },
      { id: 'bat003', nome: 'Taxa de Batismo', valor: 50.00, icone: '💰' },
      { id: 'bat004', nome: 'Curso', valor: 0.00, icone: '🎓' },
      { id: 'bat005', nome: 'Certidão de Batismo', valor: 0.00, icone: '📄' }
    ]
  },
  eucaristia: {
    nome: 'Eucaristia',
    emoji: '🍷',
    cor: '#C0392B',
    produtos: [
      { id: 'euc001', nome: 'Vela', valor: 8.00, icone: '🕯️' },
      { id: 'euc002', nome: 'Lembrança de Eucaristia', valor: 5.00, icone: '🎁' }
    ]
  },
  crisma: {
    nome: 'Crisma',
    emoji: '👑',
    cor: '#F39C12',
    produtos: [
      { id: 'cri001', nome: 'Vela', valor: 10.00, icone: '🕯️' },
      { id: 'cri002', nome: 'Lembrança de Crisma', valor: 5.00, icone: '🎁' },
      { id: 'cri003', nome: 'Taxa de Crisma', valor: 70.00, icone: '💰' },
      { id: 'cri004', nome: 'Certidão de Crisma', valor: 0.00, icone: '📄' }
    ]
  },
  matrimonio: {
    nome: 'Matrimônio',
    emoji: '💍',
    cor: '#E91E63',
    produtos: [
      { id: 'mat001', nome: 'Taxa de Matrimônio', valor: 100.00, icone: '💰' },
      { id: 'mat002', nome: 'Certidão de Nascimento', valor: 0.00, icone: '📄' }
    ]
  }
};

// Cache em memória para cada aba
let produtosCache = null;
let vendasCache = null;
let historicoCache = null;
let lastBancoModified = 0;

// MUTEX para evitar concorrência no acesso ao arquivo Excel
let fileLock = false;
let lockQueue = [];

async function acquireLock() {
  if (!fileLock) {
    fileLock = true;
    return;
  }
  // Aguardar na fila
  return new Promise(resolve => {
    lockQueue.push(resolve);
  });
}

function releaseLock() {
  if (lockQueue.length > 0) {
    const next = lockQueue.shift();
    next();
  } else {
    fileLock = false;
  }
}

/**
 * Garantir que os diretórios e arquivo Excel com abas existam
 */
async function ensureDataDirAndFiles() {
  try {
    // Criar diretório de dados se não existir
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      console.log(`[EXCEL] Diretório de dados criado: ${DATA_DIR}`);
    }

    // Criar arquivo único com abas se não existir
    if (!fs.existsSync(BANCO_DADOS_PATH)) {
      await criarBancoDadosInicial();
    }

    console.log('✅ [EXCEL] Arquivo banco_dados.xlsx inicializado com sucesso');
  } catch (err) {
    console.error('[ERROR] Erro ao garantir arquivos Excel:', err);
    throw err;
  }
}

/**
 * Criar banco de dados inicial com abas separadas
 */
async function criarBancoDadosInicial() {
  const wb = new ExcelJS.Workbook();
  
  // ABA 1: Produtos (categorias + produtos)
  const wsProdutos = wb.addWorksheet(ABA_PRODUTOS);
  wsProdutos.addRow(['ID_PRODUTO', 'ID_CATEGORIA', 'CATEGORIA_NOME', 'NOME', 'VALOR_FIXO', 'ICONE', 'CATEGORIA_ICONE', 'ATIVO']);
  
  // Preencher com catálogo padrão
  Object.entries(DEFAULT_CATALOG).forEach(([catId, cat]) => {
    (cat.produtos || []).forEach(p => {
      wsProdutos.addRow([
        p.id,
        catId,
        cat.nome,
        p.nome,
        p.valor || 0.0,
        p.icone || '',
        cat.emoji || '',
        1
      ]);
    });
  });

  // ABA 2: Vendas
  const wsVendas = wb.addWorksheet(ABA_VENDAS);
  wsVendas.addRow([
    'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
    'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
    'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO'
  ]);

  // ABA 3: Histórico
  const wsHistorico = wb.addWorksheet(ABA_HISTORICO);
  wsHistorico.addRow([
    'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
    'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
    'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO',
    'DATA_ARQUIVAMENTO'
  ]);

  await wb.xlsx.writeFile(BANCO_DADOS_PATH);
  console.log(`[EXCEL] Banco de dados inicial criado: ${BANCO_DADOS_PATH}`);
}

/**
 * Carregar produtos da aba Produtos (com cache)
 */
async function carregarProdutos() {
  try {
    const stats = fs.statSync(BANCO_DADOS_PATH);
    const modified = stats.mtimeMs;

    // Retornar cache se arquivo não foi modificado
    if (produtosCache && modified === lastBancoModified) {
      return produtosCache;
    }

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    const ws = wb.getWorksheet(ABA_PRODUTOS);

    if (!ws) {
      produtosCache = { categorias: [], produtos: [] };
      lastBancoModified = modified;
      return produtosCache;
    }

    const produtos = [];
    const categoriasMap = new Map();
    const header = [];

    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell(cell => header.push(cell.value));
      } else {
        const prod = {};
        row.eachCell((cell, colNumber) => {
          const key = header[colNumber - 1];
          if (key) prod[key] = cell.value;
        });
        
        if (prod.ID_PRODUTO && (prod.ATIVO === undefined || prod.ATIVO === 1)) {
          produtos.push(prod);
          
          // Extrair informações da categoria
          if (prod.ID_CATEGORIA && !categoriasMap.has(prod.ID_CATEGORIA)) {
            categoriasMap.set(prod.ID_CATEGORIA, {
              ID_CATEGORIA: prod.ID_CATEGORIA,
              NOME: prod.CATEGORIA_NOME || prod.ID_CATEGORIA,
              ICONE: prod.CATEGORIA_ICONE || '',
              DESCRICAO: ''
            });
          }
        }
      }
    });

    const categorias = Array.from(categoriasMap.values());
    produtosCache = { categorias, produtos };
    lastBancoModified = modified;
    return produtosCache;
  } catch (err) {
    console.error('[ERROR] Erro ao carregar produtos:', err);
    return { categorias: [], produtos: [] };
  }
}

/**
 * Carregar vendas da aba Vendas (INTERNO - sem lock, para uso dentro de operações já com lock)
 */
async function carregarVendasInterno() {
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    const ws = wb.getWorksheet(ABA_VENDAS);

    if (!ws) {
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
    console.error('[ERROR] Erro ao carregar vendas (interno):', err);
    return [];
  }
}

/**
 * Carregar vendas da aba Vendas (com mutex para evitar concorrência)
 */
async function carregarVendas() {
  await acquireLock();
  try {
    // SEMPRE ler do arquivo diretamente para garantir dados atualizados
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    const ws = wb.getWorksheet(ABA_VENDAS);

    if (!ws) {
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

    console.log(`📖 [PERSISTENCIA] Carregadas ${vendas.length} vendas do banco_dados.xlsx`);
    return vendas;
  } catch (err) {
    console.error('[ERROR] Erro ao carregar vendas:', err);
    return [];
  } finally {
    releaseLock();
  }
}

/**
 * Carregar histórico da aba Historico (com cache)
 */
async function carregarHistorico() {
  try {
    const stats = fs.statSync(BANCO_DADOS_PATH);
    const modified = stats.mtimeMs;

    // Retornar cache se arquivo não foi modificado
    if (historicoCache && modified === lastBancoModified) {
      return historicoCache;
    }

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    const ws = wb.getWorksheet(ABA_HISTORICO);

    if (!ws) {
      historicoCache = [];
      return historicoCache;
    }

    const historico = [];
    const header = [];

    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell(cell => header.push(cell.value));
      } else {
        const registro = {};
        row.eachCell((cell, colNumber) => {
          const key = header[colNumber - 1];
          if (key) registro[key] = cell.value;
        });
        if (registro.ID_VENDA) historico.push(registro);
      }
    });

    historicoCache = historico;
    return historico;
  } catch (err) {
    console.error('[ERROR] Erro ao carregar histórico:', err);
    return [];
  }
}

/**
 * Salvar produtos na aba Produtos (preservando outras abas)
 */
async function salvarProdutos(produtos) {
  try {
    // Carregar arquivo existente
    const wb = new ExcelJS.Workbook();
    
    // Se o arquivo existe, carregar para preservar outras abas
    if (fs.existsSync(BANCO_DADOS_PATH)) {
      await wb.xlsx.readFile(BANCO_DADOS_PATH);
    }

    // Remover aba antiga de produtos se existir
    const wsExistente = wb.getWorksheet(ABA_PRODUTOS);
    if (wsExistente) {
      wb.removeWorksheet(wsExistente.id);
    }

    // Criar nova aba de produtos
    const ws = wb.addWorksheet(ABA_PRODUTOS);
    ws.addRow(['ID_PRODUTO', 'ID_CATEGORIA', 'CATEGORIA_NOME', 'NOME', 'VALOR_FIXO', 'ICONE', 'CATEGORIA_ICONE', 'ATIVO']);

    produtos.forEach(prod => {
      ws.addRow([
        prod.ID_PRODUTO,
        prod.ID_CATEGORIA,
        prod.CATEGORIA_NOME || prod.ID_CATEGORIA,
        prod.NOME,
        prod.VALOR_FIXO || 0,
        prod.ICONE || '',
        prod.CATEGORIA_ICONE || '',
        prod.ATIVO !== undefined ? prod.ATIVO : 1
      ]);
    });

    await wb.xlsx.writeFile(BANCO_DADOS_PATH);
    produtosCache = null; // Invalidar cache
    lastBancoModified = fs.statSync(BANCO_DADOS_PATH).mtimeMs;
    console.log('[EXCEL] Produtos salvos com sucesso (outras abas preservadas)');
    
    // Emitir evento de mudança
    try {
      if (process && typeof process.emit === 'function') {
        process.emit('xgenesis:db-changed');
      }
    } catch (e) { /* ignore */ }
  } catch (err) {
    console.error('[ERROR] Erro ao salvar produtos:', err);
    throw err;
  }
}

/**
 * Salvar vendas na aba Vendas (INTERNO - sem lock, para uso dentro de operações já com lock)
 */
async function salvarVendasInterno(vendas) {
  try {
    const wb = new ExcelJS.Workbook();
    
    if (fs.existsSync(BANCO_DADOS_PATH)) {
      await wb.xlsx.readFile(BANCO_DADOS_PATH);
    }

    const wsExistente = wb.getWorksheet(ABA_VENDAS);
    if (wsExistente) {
      wb.removeWorksheet(wsExistente.id);
    }

    const ws = wb.addWorksheet(ABA_VENDAS);
    ws.addRow([
      'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
      'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
      'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO'
    ]);

    vendas.forEach(v => {
      ws.addRow([
        v.ID_VENDA, v.CATEGORIA, v.PRODUTO, v.QUANTIDADE, v.VALOR_UNITARIO,
        v.VALOR_TOTAL, v.DATA_HORA, v.STATUS || 'registrada', v.OBSERVACOES || '',
        v.USUARIO || 'sistema', v.STATUS_DESTINO || 0, v.DATA_SINCRONIZACAO || new Date().toISOString(),
        v.LOG_ERRO_DESTINO || '', v.STATUS_LANCADO || 0
      ]);
    });

    await wb.xlsx.writeFile(BANCO_DADOS_PATH);
    vendasCache = null;
    lastBancoModified = fs.statSync(BANCO_DADOS_PATH).mtimeMs;
    console.log('[EXCEL] Vendas salvas com sucesso (interno)');
    
    try {
      if (process && typeof process.emit === 'function') {
        process.emit('xgenesis:db-changed');
      }
    } catch (e) { /* ignore */ }
  } catch (err) {
    console.error('[ERROR] Erro ao salvar vendas (interno):', err);
    throw err;
  }
}

/**
 * Carregar produtos (INTERNO - sem lock)
 */
async function carregarProdutosInterno() {
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(BANCO_DADOS_PATH);
    const ws = wb.getWorksheet(ABA_PRODUTOS);

    if (!ws) {
      return { categorias: [], produtos: [] };
    }

    const produtos = [];
    const header = [];

    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell(cell => header.push(cell.value));
      } else {
        const produto = {};
        row.eachCell((cell, colNumber) => {
          const key = header[colNumber - 1];
          if (key) produto[key] = cell.value;
        });
        if (produto.ID_PRODUTO) produtos.push(produto);
      }
    });

    const categoriasMap = new Map();
    produtos.forEach(p => {
      if (p.ID_CATEGORIA && !categoriasMap.has(p.ID_CATEGORIA)) {
        categoriasMap.set(p.ID_CATEGORIA, {
          ID_CATEGORIA: p.ID_CATEGORIA,
          NOME: p.CATEGORIA_NOME || p.ID_CATEGORIA,
          ICONE: p.CATEGORIA_ICONE || ''
        });
      }
    });

    return { categorias: Array.from(categoriasMap.values()), produtos };
  } catch (err) {
    console.error('[ERROR] Erro ao carregar produtos (interno):', err);
    return { categorias: [], produtos: [] };
  }
}

/**
 * Salvar vendas na aba Vendas (preservando outras abas)
 * Usa mutex para evitar concorrência
 */
async function salvarVendas(vendas) {
  await acquireLock();
  try {
    // Carregar arquivo existente
    const wb = new ExcelJS.Workbook();
    
    // Se o arquivo existe, carregar para preservar outras abas
    if (fs.existsSync(BANCO_DADOS_PATH)) {
      await wb.xlsx.readFile(BANCO_DADOS_PATH);
    }

    // Remover aba antiga de vendas se existir
    const wsExistente = wb.getWorksheet(ABA_VENDAS);
    if (wsExistente) {
      wb.removeWorksheet(wsExistente.id);
    }

    // Criar nova aba de vendas
    const ws = wb.addWorksheet(ABA_VENDAS);
    ws.addRow([
      'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
      'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
      'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO'
    ]);

    vendas.forEach(v => {
      ws.addRow([
        v.ID_VENDA,
        v.CATEGORIA,
        v.PRODUTO,
        v.QUANTIDADE,
        v.VALOR_UNITARIO,
        v.VALOR_TOTAL,
        v.DATA_HORA,
        v.STATUS || 'registrada',
        v.OBSERVACOES || '',
        v.USUARIO || 'sistema',
        v.STATUS_DESTINO || 0,
        v.DATA_SINCRONIZACAO || new Date().toISOString(),
        v.LOG_ERRO_DESTINO || '',
        v.STATUS_LANCADO || 0
      ]);
    });

    await wb.xlsx.writeFile(BANCO_DADOS_PATH);
    vendasCache = null; // Invalidar cache
    lastBancoModified = fs.statSync(BANCO_DADOS_PATH).mtimeMs;
    console.log('[EXCEL] Vendas salvas com sucesso (outras abas preservadas)');
    
    // Emitir evento de mudança
    try {
      if (process && typeof process.emit === 'function') {
        process.emit('xgenesis:db-changed');
      }
    } catch (e) { /* ignore */ }
  } catch (err) {
    console.error('[ERROR] Erro ao salvar vendas:', err);
    throw err;
  } finally {
    releaseLock();
  }
}

/**
 * Salvar histórico na aba Historico (preservando outras abas)
 */
async function salvarHistorico(historico) {
  try {
    // Carregar arquivo existente
    const wb = new ExcelJS.Workbook();
    
    // Se o arquivo existe, carregar para preservar outras abas
    if (fs.existsSync(BANCO_DADOS_PATH)) {
      await wb.xlsx.readFile(BANCO_DADOS_PATH);
    }

    // Remover aba antiga de histórico se existir
    const wsExistente = wb.getWorksheet(ABA_HISTORICO);
    if (wsExistente) {
      wb.removeWorksheet(wsExistente.id);
    }

    // Criar nova aba de histórico
    const ws = wb.addWorksheet(ABA_HISTORICO);
    ws.addRow([
      'ID_VENDA', 'CATEGORIA', 'PRODUTO', 'QUANTIDADE', 'VALOR_UNITARIO',
      'VALOR_TOTAL', 'DATA_HORA', 'STATUS', 'OBSERVACOES', 'USUARIO',
      'STATUS_DESTINO', 'DATA_SINCRONIZACAO', 'LOG_ERRO_DESTINO', 'STATUS_LANCADO',
      'DATA_ARQUIVAMENTO'
    ]);

    historico.forEach(h => {
      ws.addRow([
        h.ID_VENDA,
        h.CATEGORIA,
        h.PRODUTO,
        h.QUANTIDADE,
        h.VALOR_UNITARIO,
        h.VALOR_TOTAL,
        h.DATA_HORA,
        h.STATUS || 'arquivada',
        h.OBSERVACOES || '',
        h.USUARIO || 'sistema',
        h.STATUS_DESTINO || 0,
        h.DATA_SINCRONIZACAO || '',
        h.LOG_ERRO_DESTINO || '',
        h.STATUS_LANCADO || 0,
        h.DATA_ARQUIVAMENTO || new Date().toISOString()
      ]);
    });

    await wb.xlsx.writeFile(BANCO_DADOS_PATH);
    historicoCache = null; // Invalidar cache
    lastBancoModified = fs.statSync(BANCO_DADOS_PATH).mtimeMs;
    console.log('[EXCEL] Histórico salvo com sucesso (outras abas preservadas)');
    
    // Emitir evento de mudança
    try {
      if (process && typeof process.emit === 'function') {
        process.emit('xgenesis:db-changed');
      }
    } catch (e) { /* ignore */ }
  } catch (err) {
    console.error('[ERROR] Erro ao salvar histórico:', err);
    throw err;
  }
}

/**
 * Classe de Persistência PDV usando apenas Excel
 */
class PersistenciaPDV {
  constructor() {
    this.ready = ensureDataDirAndFiles();
  }

  // ==================== CATEGORIAS ====================

  async inserir_categoria(id_categoria, nome, descricao = '', icone = '') {
    await this.ready;
    try {
      const { categorias, produtos } = await carregarProdutos();
      
      // Verificar se já existe
      const existe = categorias.find(c => c.ID_CATEGORIA.trim() === id_categoria.trim());
      if (existe) {
        console.log(`[WARN] Categoria ${id_categoria} já existe`);
        return true;
      }

      // Atualizar estrutura - adicionar categoria implicitamente através dos produtos
      console.log(`[CATEGORIA CRIADA] ${nome} - será criada ao adicionar produtos`);
      return true;
    } catch (e) {
      console.error('Erro inserir_categoria', e);
      return false;
    }
  }

  async editar_categoria(id_categoria, nome, descricao = '', icone = '') {
    await this.ready;
    try {
      console.log('🔵 [PERSISTENCIA.JS] Editando categoria no Excel...');
      console.log('  - ID:', id_categoria);
      console.log('  - Nome:', nome);
      console.log('  - Ícone recebido:', icone);

      const { categorias, produtos } = await carregarProdutos();
      
      const existe = categorias.find(c => c.ID_CATEGORIA.trim() === id_categoria.trim());
      if (!existe) {
        console.log(`[WARN] Categoria ${id_categoria} não encontrada`);
        return false;
      }

      // Atualizar todos os produtos dessa categoria
      const produtosAtualizados = produtos.map(p => {
        if (p.ID_CATEGORIA === id_categoria) {
          return {
            ...p,
            CATEGORIA_NOME: nome,
            CATEGORIA_ICONE: icone
          };
        }
        return p;
      });

      await salvarProdutos(produtosAtualizados);
      console.log('✅ [PERSISTENCIA.JS] Categoria editada e salva no Excel');
      return true;
    } catch (e) {
      console.error('❌ [PERSISTENCIA.JS] Erro editar_categoria', e);
      return false;
    }
  }

  async remover_categoria(id_categoria) {
    await this.ready;
    try {
      const { categorias, produtos } = await carregarProdutos();
      
      // Remover produtos da categoria
      const produtosRestantes = produtos.filter(p => p.ID_CATEGORIA !== id_categoria);

      await salvarProdutos(produtosRestantes);
      return true;
    } catch (e) {
      console.error('Erro remover_categoria', e);
      return false;
    }
  }

  async listar_categorias() {
    await this.ready;
    try {
      const { categorias } = await carregarProdutos();
      return categorias.map(c => ({
        id_categoria: c.ID_CATEGORIA.trim(),
        nome: c.NOME,
        descricao: c.DESCRICAO || '',
        icone: c.ICONE
      }));
    } catch (e) {
      console.error('Erro listar_categorias', e);
      return [];
    }
  }

  async atualizar_icones_categorias(map) {
    await this.ready;
    try {
      if (!map || typeof map !== 'object') return false;
      
      const { categorias, produtos } = await carregarProdutos();
      
      // Atualizar ícones nos produtos
      const produtosAtualizados = produtos.map(p => {
        if (map[p.ID_CATEGORIA]) {
          return {
            ...p,
            CATEGORIA_ICONE: map[p.ID_CATEGORIA]
          };
        }
        return p;
      });

      await salvarProdutos(produtosAtualizados);
      return true;
    } catch (e) {
      console.error('Erro atualizar_icones_categorias', e);
      return false;
    }
  }

  // ==================== PRODUTOS ====================

  async inserir_produto(id_produto, id_categoria, nome, valor_fixo = 0.0, icone = '') {
    await this.ready;
    try {
      const { categorias, produtos } = await carregarProdutos();
      
      // Verificar se já existe
      const existe = produtos.find(p => p.ID_PRODUTO.trim() === id_produto.trim());
      if (existe) {
        console.log(`[WARN] Produto ${id_produto} já existe`);
        return true;
      }

      // Buscar informações da categoria
      const categoria = categorias.find(c => c.ID_CATEGORIA === id_categoria);

      produtos.push({
        ID_PRODUTO: id_produto.trim(),
        ID_CATEGORIA: id_categoria.trim(),
        CATEGORIA_NOME: categoria ? categoria.NOME : id_categoria,
        NOME: nome,
        VALOR_FIXO: valor_fixo,
        ICONE: icone,
        CATEGORIA_ICONE: categoria ? categoria.ICONE : '',
        ATIVO: 1
      });

      await salvarProdutos(produtos);
      return true;
    } catch (e) {
      console.error('Erro inserir_produto', e);
      return false;
    }
  }

  async editar_produto(id_produto, nome, valor_fixo = 0.0, icone = '') {
    await this.ready;
    try {
      const { categorias, produtos } = await carregarProdutos();
      
      const index = produtos.findIndex(p => p.ID_PRODUTO.trim() === id_produto.trim());
      if (index === -1) {
        console.log(`[WARN] Produto ${id_produto} não encontrado`);
        return false;
      }

      produtos[index].NOME = nome;
      produtos[index].VALOR_FIXO = valor_fixo;
      produtos[index].ICONE = icone;

      await salvarProdutos(produtos);
      return true;
    } catch (e) {
      console.error('Erro editar_produto', e);
      return false;
    }
  }

  async remover_produto(id_produto) {
    await this.ready;
    try {
      const { categorias, produtos } = await carregarProdutos();
      const produtosRestantes = produtos.filter(p => p.ID_PRODUTO !== id_produto);
      await salvarProdutos(produtosRestantes);
      return true;
    } catch (e) {
      console.error('Erro remover_produto', e);
      return false;
    }
  }

  async obter_produtos_categoria(id_categoria) {
    await this.ready;
    try {
      const { produtos } = await carregarProdutos();
      return produtos
        .filter(p => p.ID_CATEGORIA === id_categoria && (p.ATIVO === undefined || p.ATIVO === 1))
        .map(p => ({
          id_produto: p.ID_PRODUTO,
          nome: p.NOME,
          valor: p.VALOR_FIXO,
          icone: p.ICONE
        }))
        .sort((a, b) => a.nome.localeCompare(b.nome));
    } catch (e) {
      console.error('Erro obter_produtos_categoria', e);
      return [];
    }
  }

  async produto_existe(id_produto) {
    await this.ready;
    try {
      const { produtos } = await carregarProdutos();
      return produtos.some(p => p.ID_PRODUTO === id_produto && (p.ATIVO === undefined || p.ATIVO === 1));
    } catch (e) {
      console.error('Erro produto_existe', e);
      return false;
    }
  }

  async listar_produtos() {
    await this.ready;
    try {
      const { categorias, produtos } = await carregarProdutos();
      
      return produtos
        .filter(p => p.ATIVO === undefined || p.ATIVO === 1)
        .map(p => ({
          id_produto: p.ID_PRODUTO.trim(),
          nome: p.NOME,
          valor_fixo: p.VALOR_FIXO,
          icone: p.ICONE,
          id_categoria: p.ID_CATEGORIA.trim(),
          categoria_nome: p.CATEGORIA_NOME || ''
        }))
        .sort((a, b) => {
          const catCompare = a.categoria_nome.localeCompare(b.categoria_nome);
          return catCompare !== 0 ? catCompare : a.nome.localeCompare(b.nome);
        });
    } catch (e) {
      console.error('Erro listar_produtos', e);
      return [];
    }
  }

  // ==================== VENDAS ====================

  async registrar_venda({ id_produto, id_categoria, quantidade, valor_unitario, observacoes, usuario }) {
    await this.ready;
    
    // Adquirir lock para operação atômica
    await acquireLock();
    try {
      // RELACIONAMENTO: Buscar dados do produto na aba Produtos
      const { produtos } = await carregarProdutosInterno();
      const produto = produtos.find(p => p.ID_PRODUTO === id_produto);
      
      // Se valor_unitario não foi fornecido, buscar da aba Produtos
      if (!valor_unitario && produto) {
        valor_unitario = produto.VALOR_FIXO || 0;
        console.log(`[RELACIONAMENTO] Valor unitário obtido da aba Produtos: ${valor_unitario}`);
      }

      const valor_subtotal = quantidade * valor_unitario;
      const id_venda = `venda_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      
      // Carregar vendas diretamente (sem lock adicional)
      const vendas = await carregarVendasInterno();
      
      vendas.push({
        ID_VENDA: id_venda,
        CATEGORIA: id_categoria,
        PRODUTO: id_produto,
        QUANTIDADE: quantidade,
        VALOR_UNITARIO: valor_unitario,
        VALOR_TOTAL: valor_subtotal,
        DATA_HORA: new Date().toISOString(),
        STATUS: 'registrada',
        OBSERVACOES: observacoes || '',
        USUARIO: usuario || 'sistema',
        STATUS_DESTINO: 0,
        DATA_SINCRONIZACAO: new Date().toISOString(),
        LOG_ERRO_DESTINO: '',
        STATUS_LANCADO: 0
      });

      await salvarVendasInterno(vendas);
      console.log(`[VENDA REGISTRADA] ${id_venda} salva na aba Vendas`);
      
      // IMPORTANTE: Invalidar cache para refletir a nova venda
      vendasCache = null;
      lastBancoModified = 0;
      console.log('✅ Cache invalidado - próximas consultas buscarão dados atualizados');
      
      return id_venda;
    } catch (e) {
      console.error('Erro registrar_venda', e);
      throw new Error(String(e));
    } finally {
      releaseLock();
    }
  }

  async remover_venda(id_venda) {
    await this.ready;
    try {
      console.log(`🗑️ [PERSISTENCIA] Iniciando remoção da venda: ${id_venda}`);
      const vendas = await carregarVendas();
      console.log(`📖 [PERSISTENCIA] Total de vendas antes: ${vendas.length}`);
      
      // Comparar como string para evitar problemas de tipo
      const idParaRemover = String(id_venda);
      const novasVendas = vendas.filter(v => String(v.ID_VENDA) !== idParaRemover);
      
      console.log(`📝 [PERSISTENCIA] Total de vendas depois: ${novasVendas.length}`);
      
      if (novasVendas.length === vendas.length) {
        console.warn(`⚠️ [PERSISTENCIA] Venda ${id_venda} não foi encontrada para remoção`);
        return false;
      }
      
      await salvarVendas(novasVendas);
      console.log(`✅ [PERSISTENCIA] Venda ${id_venda} removida do Excel com sucesso`);
      
      // IMPORTANTE: Invalidar cache para refletir a remoção
      vendasCache = null;
      historicoCache = null;
      lastBancoModified = 0;
      console.log('✅ [PERSISTENCIA] Cache invalidado');
      
      return true;
    } catch (e) {
      console.error('❌ [PERSISTENCIA] Erro remover_venda:', e);
      return false;
    }
  }

  async deletar_venda(id_venda) {
    await this.ready;
    try {
      const vendas = await carregarVendas();
      const novasVendas = vendas.filter(v => v.ID_VENDA !== id_venda);
      await salvarVendas(novasVendas);
      console.log(`✅ Venda deletada do Excel: ${id_venda}`);
      
      // IMPORTANTE: Também remover do log_financeiro.xlsx se existir
      const logPath = path.join(DATA_DIR, 'log_financeiro.xlsx');
      if (fs.existsSync(logPath)) {
        try {
          const wbLog = new ExcelJS.Workbook();
          await wbLog.xlsx.readFile(logPath);
          const wsLog = wbLog.getWorksheet('Log Financeiro');
          
          if (wsLog) {
            let rowToRemove = null;
            wsLog.eachRow((row, rowNumber) => {
              if (rowNumber > 1) { // Skip header
                const idCell = row.getCell(1);
                if (idCell.value === id_venda) {
                  rowToRemove = rowNumber;
                }
              }
            });
            
            if (rowToRemove) {
              wsLog.spliceRows(rowToRemove, 1);
              await wbLog.xlsx.writeFile(logPath);
              console.log(`✅ Venda também removida do log_financeiro.xlsx`);
            }
          }
        } catch (err) {
          console.warn('Aviso: Não foi possível remover do log_financeiro:', err.message);
        }
      }
      
      // IMPORTANTE: Invalidar cache para refletir a exclusão
      vendasCache = null;
      historicoCache = null;
      lastBancoModified = 0;
      console.log('✅ Cache invalidado - próximas consultas buscarão dados atualizados');
      
      return { ok: true, mensagem: 'Venda deletada com sucesso' };
    } catch (e) {
      console.error('❌ Erro deletar_venda', e);
      return { ok: false, erro: String(e) };
    }
  }

  async venda_duplicada(id_produto, quantidade, valor_unitario, janela_seconds = 10) {
    await this.ready;
    try {
      const vendas = await carregarVendas();
      const agora = new Date();
      const limite = new Date(agora.getTime() - janela_seconds * 1000);

      return vendas.some(v => {
        const dataVenda = new Date(v.DATA_HORA);
        return (
          v.PRODUTO === id_produto &&
          v.QUANTIDADE === quantidade &&
          Number(v.VALOR_UNITARIO) === Number(valor_unitario) &&
          dataVenda > limite
        );
      });
    } catch (e) {
      console.error('Erro venda_duplicada', e);
      return false;
    }
  }

  async obter_venda(id_venda) {
    await this.ready;
    try {
      const vendas = await carregarVendas();
      const venda = vendas.find(v => v.ID_VENDA === id_venda);
      
      if (!venda) return null;

      // RELACIONAMENTO: Buscar informações na aba Produtos
      const { categorias, produtos } = await carregarProdutos();
      const produto = produtos.find(p => p.ID_PRODUTO === venda.PRODUTO);
      const categoria = categorias.find(c => c.ID_CATEGORIA === venda.CATEGORIA);

      return {
        id_venda: venda.ID_VENDA,
        id_produto: venda.PRODUTO,
        id_categoria: venda.CATEGORIA,
        quantidade: venda.QUANTIDADE,
        valor_unitario: venda.VALOR_UNITARIO,
        valor_subtotal: venda.VALOR_TOTAL,
        data_hora: venda.DATA_HORA,
        status: venda.STATUS,
        observacoes: venda.OBSERVACOES,
        usuario: venda.USUARIO,
        produto_nome: produto ? produto.NOME : '',
        categoria_nome: categoria ? categoria.NOME : ''
      };
    } catch (e) {
      console.error('Erro obter_venda', e);
      return null;
    }
  }

  async listar_vendas_pendentes_excel(limit = 100) {
    await this.ready;
    try {
      const vendas = await carregarVendas();
      
      // RELACIONAMENTO: Buscar informações na aba Produtos
      const { categorias, produtos } = await carregarProdutos();

      return vendas
        .filter(v => v.STATUS_DESTINO === 0)
        .slice(0, limit)
        .map(v => {
          const produto = produtos.find(p => p.ID_PRODUTO === v.PRODUTO);
          const categoria = categorias.find(c => c.ID_CATEGORIA === v.CATEGORIA);
          
          return {
            id_venda: v.ID_VENDA,
            categoria: categoria ? categoria.NOME : v.CATEGORIA,
            produto: produto ? produto.NOME : v.PRODUTO,
            quantidade: v.QUANTIDADE,
            valor_unitario: v.VALOR_UNITARIO,
            valor_subtotal: v.VALOR_TOTAL,
            data_hora: v.DATA_HORA,
            status: v.STATUS,
            observacoes: v.OBSERVACOES,
            usuario: v.USUARIO
          };
        });
    } catch (e) {
      console.error('Erro listar_vendas_pendentes_excel', e);
      return [];
    }
  }

  async marcar_sincronizado_excel(id_venda) {
    // Não é mais necessário com Excel único
    return true;
  }

  async obter_vendas_recentes(limit = 10) {
    await this.ready;
    try {
      console.log('Executando obter_vendas_recentes com limite:', limit);
      const vendas = await carregarVendas();
      
      // RELACIONAMENTO: Buscar informações na aba Produtos
      const { categorias, produtos } = await carregarProdutos();

      const vendasOrdenadas = vendas
        .sort((a, b) => new Date(b.DATA_HORA) - new Date(a.DATA_HORA))
        .slice(0, limit)
        .map(v => {
          const produto = produtos.find(p => p.ID_PRODUTO === v.PRODUTO);
          const categoria = categorias.find(c => c.ID_CATEGORIA === v.CATEGORIA);
          
          return {
            id_venda: v.ID_VENDA,
            id_produto: v.PRODUTO,
            id_categoria: v.CATEGORIA,
            quantidade: v.QUANTIDADE,
            valor_unitario: v.VALOR_UNITARIO,
            valor_subtotal: v.VALOR_TOTAL,
            data_hora: v.DATA_HORA,
            status: v.STATUS,
            status_lancado: v.STATUS_LANCADO || 0,
            produto_nome: produto ? produto.NOME : '',
            categoria_nome: categoria ? categoria.NOME : ''
          };
        });

      console.log('Resultado da consulta obter_vendas_recentes:', vendasOrdenadas);
      return vendasOrdenadas;
    } catch (e) {
      console.error('Erro ao executar obter_vendas_recentes:', e);
      return [];
    }
  }

  async obter_todas_vendas() {
    await this.ready;
    try {
      const vendas = await carregarVendas();
      return vendas.map(v => ({
        id_venda: v.ID_VENDA,
        id_produto: v.PRODUTO,
        id_categoria: v.CATEGORIA,
        quantidade: v.QUANTIDADE,
        valor_unitario: v.VALOR_UNITARIO,
        valor_subtotal: v.VALOR_TOTAL,
        data_hora: v.DATA_HORA,
        status: v.STATUS,
        observacoes: v.OBSERVACOES,
        usuario: v.USUARIO,
        status_destino: v.STATUS_DESTINO || 0,
        data_sincronizacao: v.DATA_SINCRONIZACAO,
        log_erro_destino: v.LOG_ERRO_DESTINO,
        status_lancado: v.STATUS_LANCADO || 0
      }));
    } catch (e) {
      console.error('Erro obter_todas_vendas', e);
      return [];
    }
  }

  async inserir_venda_completa(vendaObj) {
    await this.ready;
    try {
      const vendas = await carregarVendas();
      
      // Verificar se já existe
      const existe = vendas.find(v => v.ID_VENDA === vendaObj.id_venda);
      if (existe) {
        console.log(`[WARN] Venda ${vendaObj.id_venda} já existe`);
        return true;
      }

      vendas.push({
        ID_VENDA: vendaObj.id_venda,
        CATEGORIA: vendaObj.id_categoria,
        PRODUTO: vendaObj.id_produto,
        QUANTIDADE: vendaObj.quantidade,
        VALOR_UNITARIO: vendaObj.valor_unitario,
        VALOR_TOTAL: vendaObj.valor_subtotal,
        DATA_HORA: vendaObj.data_hora || new Date().toISOString(),
        STATUS: vendaObj.status || 'registrada',
        OBSERVACOES: vendaObj.observacoes || '',
        USUARIO: vendaObj.usuario || 'sistema',
        STATUS_DESTINO: vendaObj.status_destino || 0,
        DATA_SINCRONIZACAO: vendaObj.data_sincronizacao || new Date().toISOString(),
        LOG_ERRO_DESTINO: vendaObj.log_erro_destino || '',
        STATUS_LANCADO: vendaObj.status_lancado || 0
      });

      await salvarVendas(vendas);
      return true;
    } catch (e) {
      console.error('Erro inserir_venda_completa', e);
      return false;
    }
  }

  // ==================== RESUMOS E AUDITORIA ====================

  async obter_resumo_vendas() {
    await this.ready;
    try {
      // 📊 RESUMO FINANCEIRO AGORA LÊ DO BANCO_DADOS.XLSX (sincronizado)
      // Isso garante que apagamentos manuais do log sejam refletidos no resumo
      const vendas = await carregarVendas();
      
      const agora = new Date();
      const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
      const semanaAtras = new Date(hoje.getTime() - 6 * 24 * 60 * 60 * 1000);
      const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
      
      const calcularResumo = (filtro) => {
        const vendasFiltradas = vendas.filter(filtro);
        return {
          total: vendasFiltradas.reduce((sum, v) => sum + (Number(v.VALOR_TOTAL) || 0), 0),
          qtd: vendasFiltradas.length
        };
      };
      
      const resumo = {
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
      
      console.log('📊 [PERSISTENCIA] Resumo obtido do banco_dados.xlsx sincronizado:', resumo);
      return resumo;
    } catch (e) {
      console.error('❌ [PERSISTENCIA] Erro ao obter resumo de vendas:', e);
      return {
        dia: { total: 0, qtd: 0 },
        semana: { total: 0, qtd: 0 },
        mes: { total: 0, qtd: 0 }
      };
    }
  }

  async registrar_auditoria(id_evento, tipo_evento, descricao, usuario = null) {
    // Implementação simplificada - poderia criar planilha de auditoria se necessário
    console.log(`[AUDITORIA] ${tipo_evento}: ${descricao} (${usuario})`);
    return true;
  }

  // ==================== HISTÓRICO ====================

  /**
   * Arquivar vendas antigas para a aba Histórico
   * @param {number} diasParaArquivar - Vendas com mais de X dias serão movidas para histórico
   * @returns {number} - Quantidade de vendas arquivadas
   */
  async arquivarVendasAntigas(diasParaArquivar = 90) {
    await this.ready;
    try {
      const vendas = await carregarVendas();
      const historico = await carregarHistorico();
      
      const dataLimite = new Date();
      dataLimite.setDate(dataLimite.getDate() - diasParaArquivar);
      
      // Separar vendas antigas das recentes
      const vendasAntigas = [];
      const vendasRecentes = [];
      
      vendas.forEach(v => {
        const dataVenda = new Date(v.DATA_HORA);
        if (dataVenda < dataLimite) {
          // Adicionar ao histórico com data de arquivamento
          vendasAntigas.push({
            ...v,
            DATA_ARQUIVAMENTO: new Date().toISOString()
          });
        } else {
          vendasRecentes.push(v);
        }
      });
      
      if (vendasAntigas.length > 0) {
        // Adicionar vendas antigas ao histórico existente
        const novoHistorico = [...historico, ...vendasAntigas];
        
        // Salvar histórico atualizado e vendas filtradas
        await salvarHistorico(novoHistorico);
        await salvarVendas(vendasRecentes);
        
        console.log(`[HISTÓRICO] ${vendasAntigas.length} vendas movidas para histórico`);
      }
      
      return vendasAntigas.length;
    } catch (e) {
      console.error('Erro arquivarVendasAntigas', e);
      return 0;
    }
  }

  /**
   * Obter vendas do histórico
   * @param {number} limit - Limite de registros a retornar
   * @returns {Array} - Array de vendas do histórico
   */
  async obterHistorico(limit = 100) {
    await this.ready;
    try {
      const historico = await carregarHistorico();
      
      // RELACIONAMENTO: Buscar informações na aba Produtos
      const { categorias, produtos } = await carregarProdutos();
      
      return historico
        .sort((a, b) => new Date(b.DATA_ARQUIVAMENTO || b.DATA_HORA) - new Date(a.DATA_ARQUIVAMENTO || a.DATA_HORA))
        .slice(0, limit)
        .map(h => {
          const produto = produtos.find(p => p.ID_PRODUTO === h.PRODUTO);
          const categoria = categorias.find(c => c.ID_CATEGORIA === h.CATEGORIA);
          
          return {
            id_venda: h.ID_VENDA,
            categoria: categoria ? categoria.NOME : h.CATEGORIA,
            produto: produto ? produto.NOME : h.PRODUTO,
            quantidade: h.QUANTIDADE,
            valor_unitario: h.VALOR_UNITARIO,
            valor_subtotal: h.VALOR_TOTAL,
            data_hora: h.DATA_HORA,
            data_arquivamento: h.DATA_ARQUIVAMENTO,
            status: h.STATUS,
            observacoes: h.OBSERVACOES,
            usuario: h.USUARIO
          };
        });
    } catch (e) {
      console.error('Erro obterHistorico', e);
      return [];
    }
  }

  /**
   * Mover venda específica para o histórico
   * @param {string} id_venda - ID da venda a ser arquivada
   * @returns {boolean} - Sucesso da operação
   */
  async moverVendaParaHistorico(id_venda) {
    await this.ready;
    try {
      const vendas = await carregarVendas();
      const historico = await carregarHistorico();
      
      const index = vendas.findIndex(v => v.ID_VENDA === id_venda);
      if (index === -1) {
        console.log(`[WARN] Venda ${id_venda} não encontrada`);
        return false;
      }
      
      // Remover da lista de vendas e adicionar ao histórico
      const vendaArquivada = {
        ...vendas[index],
        DATA_ARQUIVAMENTO: new Date().toISOString()
      };
      
      vendas.splice(index, 1);
      historico.push(vendaArquivada);
      
      // Salvar ambas as abas
      await salvarVendas(vendas);
      await salvarHistorico(historico);
      
      // IMPORTANTE: Invalidar cache para refletir as mudanças
      vendasCache = null;
      historicoCache = null;
      lastBancoModified = 0;
      console.log('✅ Cache invalidado - próximas consultas buscarão dados atualizados');
      
      console.log(`[HISTÓRICO] Venda ${id_venda} movida para histórico`);
      return true;
    } catch (e) {
      console.error('Erro moverVendaParaHistorico', e);
      return false;
    }
  }

  // ==================== SINCRONIZAÇÃO ====================

  /**
   * Sincronizar vendas processadas do log_financeiro.xlsx para banco_dados.xlsx
   */
  async sincronizar_vendas_do_log() {
    await this.ready;
    try {
      const LOG_FINANCEIRO_PATH = path.join(DATA_DIR, 'log_financeiro.xlsx');
      const BANCO_DADOS_PATH = path.join(DATA_DIR, 'banco_dados.xlsx');

      // Verificar se log_financeiro.xlsx existe
      if (!fs.existsSync(LOG_FINANCEIRO_PATH)) {
        console.log('Arquivo log_financeiro.xlsx não encontrado');
        return { ok: false, error: 'Arquivo log_financeiro.xlsx não encontrado' };
      }

      // Carregar log_financeiro.xlsx
      const wbLog = new ExcelJS.Workbook();
      await wbLog.xlsx.readFile(LOG_FINANCEIRO_PATH);
      const wsLog = wbLog.getWorksheet('Log Financeiro');

      if (!wsLog) {
        return { ok: false, error: 'Aba "Log Financeiro" não encontrada' };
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

          if (venda.ID_VENDA && venda.STATUS_LANCADO === 1) {
            // Verificar se já existe na aba Vendas
            let exists = false;
            let existingRow = null;
            wsVendas.eachRow((r, rn) => {
              if (rn > 1) { // Pular header
                const idCell = r.getCell(1); // ID_VENDA está na coluna 1
                if (idCell.value === venda.ID_VENDA) {
                  exists = true;
                  existingRow = r;
                }
              }
            });

            if (!exists) {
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
              // Atualizar venda existente
              existingRow.getCell(8).value = venda.STATUS || 'finalizada'; // STATUS
              existingRow.getCell(11).value = venda.STATUS_DESTINO || 2; // STATUS_DESTINO
              existingRow.getCell(12).value = venda.DATA_SINCRONIZACAO || new Date().toISOString(); // DATA_SINCRONIZACAO
              existingRow.getCell(13).value = venda.LOG_ERRO_DESTINO || ''; // LOG_ERRO_DESTINO
              existingRow.getCell(14).value = venda.STATUS_LANCADO || 1; // STATUS_LANCADO
              imported++;
            }
          }
        }
      });

      // Salvar banco_dados.xlsx
      await wbBanco.xlsx.writeFile(BANCO_DADOS_PATH);
      console.log(`${imported} vendas sincronizadas com sucesso!`);
      
      // IMPORTANTE: Invalidar cache para que próximas consultas reflitam as atualizações
      vendasCache = null;
      lastBancoModified = 0;
      console.log('✅ Cache de vendas invalidado - próximas consultas buscarão dados atualizados');
      
      return { ok: true, imported };
    } catch (e) {
      console.error('Erro sincronizar_vendas_do_log', e);
      return { ok: false, error: String(e) };
    }
  }

  // ==================== MÉTODOS DE COMPATIBILIDADE ====================

  async forcarSalvamento() {
    // Com Excel, não é necessário forçar salvamento
    return true;
  }

  getRunFunction() {
    // Retornar função vazia para compatibilidade
    return () => {};
  }

  getDb() {
    // Retornar null para compatibilidade (não há mais DB)
    return null;
  }

  /**
   * Limpa TODAS as vendas do banco_dados.xlsx
   * Remove todos os registros mantendo apenas o cabeçalho
   * ⚠️ OPERAÇÃO IRREVERSÍVEL
   * @returns {boolean} true se limpado com sucesso
   */
  async limpar_vendas_todas() {
    try {
      const vendas = [];
      // Escrever arquivo com apenas cabeçalho
      await this.salvarVendas(vendas);
      console.log('✅ [PERSISTÊNCIA] Todas as vendas do banco_dados foram limpas');
      return true;
    } catch (err) {
      console.error('❌ [PERSISTÊNCIA] Erro ao limpar vendas:', err);
      return false;
    }
  }

  // 🔄 IMPORTANTE: Invalidar cache quando dados são alterados externamente
  invalidarCache() {
    console.log('🔄 [PERSISTÊNCIA] Invalidando cache de vendas, produtos e histórico...');
    produtosCache = null;
    vendasCache = null;
    historicoCache = null;
    lastBancoModified = 0;
    console.log('✅ [PERSISTÊNCIA] Cache invalidado');
  }
}

module.exports = PersistenciaPDV;

