const Persistencia = require('../src/persistencia');
const simClass = require('../src/rpa/simulador');
const Persistencia = require('../src/persistencia');

(async () => {
  try {
    console.log('--- Iniciando simulação completa (registrar -> sync Excel -> rodar simulador) ---');

    // 1. Certificar produtos
    let produtos = await Persistencia.listar_produtos();
    if (!produtos || produtos.length === 0) {
      console.log('Nenhum produto encontrado. Criando produto de teste...');
      await Persistencia.inserir_categoria('auto_cat', 'Auto Categoria');
      await Persistencia.inserir_produto('auto001', 'auto_cat', 'Produto Auto', 12.5);
      produtos = await Persistencia.listar_produtos();
    }

    const produto = produtos[0];

    // 2. Registrar venda
    const vendaDados = {
      id_produto: produto.id_produto,
      id_categoria: produto.id_categoria || produto.id_categoria,
      quantidade: 3,
      valor_unitario: produto.valor_fixo || 0,
      observacoes: 'Simulação UI automática',
      usuario: 'auto-tester'
    };

    console.log('Registrando venda:', vendaDados);
    const id_venda = await Persistencia.registrar_venda(vendaDados);
    console.log('ID da venda registrada:', id_venda);

    // 3. Sincronizar para Excel (reusar script logic)
    const sync = require('./sync-latest-sale-to-excel');
    // The sync script is self-contained; call it by requiring its module if it exposes a function.
    // But since it is a script, call it via spawn is simpler. We'll require the implementation directly here.

    // Instead, replicate minimal sync logic inline for reliability
    const ExcelJS = require('exceljs');
    const path = require('path');
    const fs = require('fs');
    const vendas = await Persistencia.obter_vendas_recentes(1);
    const venda = vendas[0];
    const DATA_DIR = path.join(__dirname, '..', 'dados');
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const filePath = path.join(DATA_DIR, 'log_financeiro.xlsx');

    const COLUNAS = [
      'ID_PDV','ID_PRODUTO','DATA_HORA','CATEGORIA','PRODUTO','QUANTIDADE','VALOR_UNITARIO','VALOR_TOTAL','OPERADOR','CADASTRADO','STATUS_DESTINO','DATA_SINCRONIZACAO','LOG_ERRO_DESTINO','OBSERVACOES'
    ];

    const wb = fs.existsSync(filePath) ? new ExcelJS.Workbook() : new ExcelJS.Workbook();
    if (fs.existsSync(filePath)) await wb.xlsx.readFile(filePath);
    let ws = wb.getWorksheet('Log Financeiro');
    if (!ws) ws = wb.addWorksheet('Log Financeiro');
    if (ws.rowCount === 0) ws.addRow(COLUNAS);

    const row = [];
    row.push(venda.id_venda || '');
    row.push(venda.id_produto || '');
    row.push(venda.data_hora || '');
    row.push(venda.categoria_nome || venda.categoria || '');
    row.push(venda.produto_nome || venda.produto || '');
    row.push(venda.quantidade || 0);
    row.push(venda.valor_unitario || 0);
    row.push(venda.valor_subtotal || 0);
    row.push(venda.usuario || '');
    row.push(venda.cadastrado || 'Sim');
    row.push(venda.status_destino || 0);
    row.push(venda.data_sincronizacao || '');
    row.push(venda.log_erro_destino || '');
    row.push(venda.observacoes || '');

    ws.addRow(row);
    await wb.xlsx.writeFile(filePath);
    console.log('Venda sincronizada ao Excel:', filePath);

    await Persistencia.marcar_sincronizado_excel(venda.id_venda);
    console.log('Venda marcada como sincronizada no Excel.');

    // 4. Rodar simulador
    const simulador = new simClass(filePath);
    const loaded = await simulador.carregarExcel();
    if (!loaded) { console.error('Erro ao carregar Excel no simulador'); return; }
    await simulador.processar_vendas_pendentes();
    await simulador.salvarExcel();
    const rel = simulador.obter_relatorio();
    console.log('Relatório do simulador:', JSON.stringify(rel, null, 2));

    console.log('--- Simulação completa finalizada ---');
  } catch (e) {
    console.error('Erro na simulação completa:', e);
  }
})();