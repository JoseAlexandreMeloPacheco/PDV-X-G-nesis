const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');

const DATA_DIR = path.join(__dirname, '..', '..', 'dados');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'x_genesis.sqlite');

// Schema (same as original)
const SCHEMA_SQLITE = `
CREATE TABLE IF NOT EXISTS categorias (
    id_categoria TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    descricao TEXT,
    icone TEXT
);
CREATE TABLE IF NOT EXISTS produtos (
    id_produto TEXT PRIMARY KEY,
    id_categoria TEXT NOT NULL,
    nome TEXT NOT NULL,
    valor_fixo REAL NOT NULL,
    icone TEXT,
    ativo INTEGER DEFAULT 1,
    FOREIGN KEY(id_categoria) REFERENCES categorias(id_categoria)
);
CREATE TABLE IF NOT EXISTS vendas (
    id_venda TEXT PRIMARY KEY,
    id_produto TEXT NOT NULL,
    id_categoria TEXT NOT NULL,
    quantidade INTEGER NOT NULL,
    valor_unitario REAL NOT NULL,
    valor_subtotal REAL NOT NULL,
    data_hora TEXT DEFAULT (datetime('now')),
    status TEXT DEFAULT 'registrada',
    cadastrado TEXT DEFAULT 'Sim',
    status_theos INTEGER DEFAULT 0,
    data_sincronizacao TEXT,
    log_erro_theos TEXT,
    sincronizado_excel INTEGER DEFAULT 0,
    observacoes TEXT,
    usuario TEXT DEFAULT 'sistema'
);
CREATE TABLE IF NOT EXISTS itens_venda (
    id_item TEXT PRIMARY KEY,
    id_venda TEXT NOT NULL,
    id_produto TEXT NOT NULL,
    quantidade INTEGER NOT NULL,
    valor_unitario REAL NOT NULL,
    valor_total REAL NOT NULL,
    status_theos INTEGER DEFAULT 0,
    data_item TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS auditoria (
    id_evento TEXT PRIMARY KEY,
    tipo_evento TEXT NOT NULL,
    descricao TEXT,
    usuario TEXT,
    timestamp TEXT DEFAULT (datetime('now')),
    ip_address TEXT
);
CREATE TABLE IF NOT EXISTS sincronizacao_theos (
    id_sync TEXT PRIMARY KEY,
    id_venda TEXT NOT NULL,
    tipo_sync TEXT DEFAULT 'venda',
    status TEXT DEFAULT 'pendente',
    tentativas INTEGER DEFAULT 0,
    ultima_tentativa TEXT,
    proxima_tentativa TEXT,
    mensagem_erro TEXT
);
CREATE TABLE IF NOT EXISTS log_sincronizacao_excel (
    id_log TEXT PRIMARY KEY,
    id_venda TEXT NOT NULL,
    data_sincronizacao TEXT DEFAULT (datetime('now')),
    status TEXT DEFAULT 'sincronizado',
    linha_excel INTEGER
);
`;

let SQL = null;
let db = null;

async function initDb() {
  if (db) return db;
  SQL = await initSqlJs({
    locateFile: file => {
      try {
        if (process && process.resourcesPath) return path.join(process.resourcesPath, 'sql-wasm.wasm');
      } catch (e) {}
      return path.join(__dirname, '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
    }
  });

  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(new Uint8Array(buf));
  } else {
    db = new SQL.Database();
    db.run(SCHEMA_SQLITE);
    fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
  }

  return db;
}

function saveDb() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function normalizeParams(params) {
  return params.map(p => (p === undefined ? null : p));
}

function run(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.run(normalizeParams(params));
  } finally {
    stmt.free();
  }
  saveDb();
}

function getRow(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(normalizeParams(params));
    const ok = stmt.step();
    if (!ok) return null;
    return stmt.getAsObject();
  } finally {
    stmt.free();
  }
}

function allRows(sql, params = []) {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(normalizeParams(params));
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

class PersistenciaPDV {
  constructor() {
    this.ready = initDb();
  }

  async inserir_categoria(id_categoria, nome, descricao = '', icone = '') {
    await this.ready;
    try { run(`INSERT OR IGNORE INTO categorias (id_categoria,nome,descricao,icone) VALUES (?,?,?,?)`, [id_categoria, nome, descricao, icone]); return true; }
    catch (e) { console.error('Erro inserir_categoria', e); return false; }
  }

  async inserir_produto(id_produto, id_categoria, nome, valor_fixo = 0.0, icone = '') {
    await this.ready;
    try { run(`INSERT OR IGNORE INTO produtos (id_produto,id_categoria,nome,valor_fixo,icone) VALUES (?,?,?,?,?)`, [id_produto, id_categoria, nome, valor_fixo, icone]); return true; }
    catch (e) { console.error('Erro inserir_produto', e); return false; }
  }

  async obter_produtos_categoria(id_categoria) {
    await this.ready;
    try {
      const rows = allRows(`SELECT id_produto,nome,valor_fixo as valor,icone FROM produtos WHERE id_categoria = ? AND ativo = 1 ORDER BY nome`, [id_categoria]);
      return rows.map(r => ({ id_produto: r.id_produto, nome: r.nome, valor: r.valor, icone: r.icone }));
    } catch (e) { console.error('Erro obter_produtos_categoria', e); return []; }
  }

  async produto_existe(id_produto) {
    await this.ready;
    try { const row = getRow(`SELECT COUNT(*) as count FROM produtos WHERE id_produto = ? AND ativo = 1`, [id_produto]); return row && row.count > 0; }
    catch (e) { console.error('Erro produto_existe', e); return false; }
  }

  async venda_duplicada(id_produto, quantidade, valor_unitario, janela_seconds = 10) {
    await this.ready;
    try {
      const vu = Number(valor_unitario ?? 0);
      const row = getRow(`SELECT COUNT(*) as count FROM vendas WHERE id_produto = ? AND quantidade = ? AND valor_unitario = ? AND datetime(data_hora) > datetime('now', ?)`, [id_produto, quantidade, vu, `-${janela_seconds} seconds`]);
      return row && row.count > 0;
    } catch (e) { console.error('Erro venda_duplicada', e); return false; }
  }

  async registrar_venda({ id_produto, id_categoria, quantidade, valor_unitario, observacoes = '', usuario = 'sistema' }) {
    await this.ready;
    try {
      if (!Number.isInteger(quantidade) || quantidade <= 0) return null;
      if (!await this.produto_existe(id_produto)) return null;
      const vu = Number(valor_unitario ?? 0);
      const subtotal = quantidade * vu;
      const id_venda = require('crypto').randomUUID();
      const dup = await this.venda_duplicada(id_produto, quantidade, vu);
      if (dup) return null;
      run(`INSERT INTO vendas (id_venda,id_produto,id_categoria,quantidade,valor_unitario,valor_subtotal,status,cadastrado,status_theos,observacoes,usuario) VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [id_venda, id_produto, id_categoria, quantidade, vu, subtotal, 'registrada', 'Sim', 0, observacoes, usuario]);
      await this.registrar_auditoria(require('crypto').randomUUID(), 'venda', `Venda ${id_venda} registrada`, usuario);
      return id_venda;
    } catch (e) { console.error('Erro registrar_venda', e); await this.registrar_auditoria(require('crypto').randomUUID(), 'erro', `Erro ao registrar venda: ${String(e)}`, 'sistema'); return null; }
  }

  async obter_venda(id_venda) { await this.ready; try { const row = getRow(`SELECT v.*, p.nome as produto_nome, c.nome as categoria_nome FROM vendas v LEFT JOIN produtos p ON v.id_produto = p.id_produto LEFT JOIN categorias c ON v.id_categoria = c.id_categoria WHERE v.id_venda = ?`, [id_venda]); return row || null; } catch (e) { console.error('Erro obter_venda', e); return null; } }

  async listar_vendas_pendentes_excel(limit = 100) { await this.ready; try { const rows = allRows(`SELECT v.*, p.nome as produto_nome, c.nome as categoria_nome FROM vendas v JOIN produtos p ON v.id_produto = p.id_produto JOIN categorias c ON v.id_categoria = c.id_categoria WHERE v.status_theos = 0 ORDER BY v.data_hora LIMIT ?`, [limit]); return rows.map(r => ({ id_venda: r.id_venda, categoria: r.categoria_nome, produto: r.produto_nome, quantidade: r.quantidade, valor_unitario: r.valor_unitario, valor_subtotal: r.valor_subtotal, data_hora: r.data_hora, status: r.status, observacoes: r.observacoes, usuario: r.usuario })); } catch (e) { console.error('Erro listar_vendas_pendentes_excel', e); return []; } }

  async marcar_sincronizado_excel(id_venda) { await this.ready; try { run(`UPDATE vendas SET sincronizado_excel = 1 WHERE id_venda = ?`, [id_venda]); return true; } catch (e) { console.error('Erro marcar_sincronizado_excel', e); return false; } }

  async obter_vendas_recentes(limit = 10) { await this.ready; try { const rows = allRows(`SELECT v.id_venda, v.id_produto, v.id_categoria, v.quantidade, v.valor_unitario, v.valor_subtotal, v.data_hora, v.status, p.nome as produto_nome, c.nome as categoria_nome FROM vendas v LEFT JOIN produtos p ON v.id_produto = p.id_produto LEFT JOIN categorias c ON v.id_categoria = c.id_categoria ORDER BY v.data_hora DESC LIMIT ?`, [limit]); return rows; } catch (e) { console.error('Erro obter_vendas_recentes', e); return []; } }

  async registrar_auditoria(id_evento, tipo_evento, descricao, usuario = null) { await this.ready; try { run(`INSERT INTO auditoria (id_evento,tipo_evento,descricao,usuario) VALUES (?,?,?,?)`, [id_evento, tipo_evento, descricao, usuario]); return true; } catch (e) { console.error('Erro registrar_auditoria', e); return false; } }

  async listar_produtos() { await this.ready; try { const rows = allRows(`SELECT p.id_produto, p.nome, p.valor_fixo, p.icone, p.id_categoria, c.nome as categoria_nome FROM produtos p JOIN categorias c ON p.id_categoria = c.id_categoria WHERE p.ativo = 1 ORDER BY c.nome, p.nome`, []); return rows.map(r => ({ id_produto: r.id_produto, nome: r.nome, valor_fixo: r.valor_fixo, icone: r.icone, id_categoria: r.id_categoria, categoria_nome: r.categoria_nome })); } catch (e) { console.error('Erro listar_produtos', e); return []; } }
}

module.exports = PersistenciaPDV;
