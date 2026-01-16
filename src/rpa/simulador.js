const ExcelJS = require('exceljs');
const { join } = require('path');
const fs = require('fs');
const dayjs = require('dayjs');

class SimuladorTheosRPA {
  constructor(arquivoExcel) {
    this.arquivoExcel = arquivoExcel || join(__dirname, '..', '..', 'dados', 'log_financeiro.xlsx');
    this.df = null; // will hold rows as array of objects
    this.estatisticas = {
      total_processadas: 0,
      sucessos: 0,
      erros: 0,
      ja_sincronizadas: 0,
      tempo_total_ms: 0
    };
    this.log = [];
  }

  _log(msg) {
    const ts = dayjs().format('YYYY-MM-DD HH:mm:ss');
    this.log.push(`[${ts}] ${msg}`);
    console.log(`[Simulador] ${msg}`);
  }

  async carregarExcel() {
    try {
      if (!fs.existsSync(this.arquivoExcel)) {
        this._log(`Arquivo não encontrado: ${this.arquivoExcel}`);
        return false;
      }

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(this.arquivoExcel);
      const ws = wb.getWorksheet('Log Financeiro') || wb.worksheets[0];

      const rows = [];
      const header = [];
      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) {
          row.eachCell((cell) => header.push(cell.value));
        } else {
          const obj = {};
          row.eachCell((cell, colNumber) => {
            const key = header[colNumber - 1] || `col${colNumber}`;
            obj[key] = cell.value;
          });
          rows.push(obj);
        }
      });

      this.workbook = wb;
      this.worksheet = ws;
      this.header = header;
      this.df = rows;
      this._log(`Arquivo carregado: ${rows.length} linhas`);
      return true;
    } catch (err) {
      this._log(`Erro ao carregar Excel: ${err}`);
      return false;
    }
  }

  _verificar_quantidade(quantidade) {
    const q = Number(quantidade);
    if (Number.isNaN(q)) return [false, `Quantidade inválida (recebido: ${quantidade})`];
    if (q <= 0) return [false, `Quantidade deve ser positiva (recebido: ${q})`];
    if (!Number.isInteger(q)) return [false, `Quantidade não pode ter decimais (recebido: ${q})`];
    return [true, ''];
  }

  _verificar_valor(valor, nomeCampo = 'Valor') {
    const v = Number(valor);
    if (Number.isNaN(v)) return [false, `${nomeCampo} inválido (recebido: ${valor})`];
    if (v < 0) return [false, `${nomeCampo} não pode ser negativo (recebido: ${v})`];
    const s = String(valor);
    const decimals = s.includes('.') ? s.split('.')[1].length : 0;
    if (decimals > 2) return [false, `${nomeCampo} não pode ter mais de 2 casas decimais`];
    return [true, ''];
  }

  _verificar_data(dataStr) {
    if (dataStr === null || dataStr === undefined) return [false, `Data vazia`];
    const s = String(dataStr);
    const parsed = dayjs(s, 'YYYY-MM-DD HH:mm:ss', true);
    if (!parsed.isValid()) return [false, `Data deve estar em formato ISO 8601 (YYYY-MM-DD HH:MM:SS): ${s}`];
    return [true, ''];
  }

  async processar_vendas_pendentes() {
    if (!this.df) {
      this._log('Nenhum arquivo carregado');
      return false;
    }

    const PENDENTE = 0;
    const SUCESSO = 2;
    const ERRO = 3;

    const pendentes = this.df.filter(r => Number(r['STATUS_THEOS'] || 0) === PENDENTE);
    if (pendentes.length === 0) {
      this._log('Nenhuma venda pendente para processar');
      return true;
    }

    this._log(`Encontradas ${pendentes.length} vendas pendentes`);
    const t0 = Date.now();

    // process each
    for (let i = 0; i < this.df.length; i++) {
      const linha = this.df[i];
      if (Number(linha['STATUS_THEOS'] || 0) !== PENDENTE) continue;

      const tempoInicio = Date.now();
      let validacao = true;
      let logErro = '';

      // QUANTIDADE
      const [qok, qmsg] = this._verificar_quantidade(linha['QUANTIDADE']);
      if (!qok) { validacao = false; logErro = `Validação de Quantidade falhou: ${qmsg}`; }

      // VALORES
      const [vuok, vumsg] = this._verificar_valor(linha['VALOR_UNITARIO'], 'Valor Unitário');
      if (!vuok) { validacao = false; logErro = `Validação de Valor Unitário falhou: ${vumsg}`; }
      const [vtok, vtmsg] = this._verificar_valor(linha['VALOR_TOTAL'], 'Valor Total');
      if (!vtok) { validacao = false; logErro = `Validação de Valor Total falhou: ${vtmsg}`; }

      // DATA
      const [dok, dmsg] = this._verificar_data(linha['DATA_HORA']);
      if (!dok) { validacao = false; logErro = `Validação de Data/Hora falhou: ${dmsg}`; }

      if (!validacao) {
        linha['STATUS_THEOS'] = ERRO;
        linha['LOG_ERRO_THEOS'] = logErro;
        this.estatisticas.erros += 1;
        this._log(`Linha ${i + 1} falhou validação: ${logErro}`);
      } else {
        // Simulate processing success (simple random error simulation)
        const taxaErro = 0.05;
        if (Math.random() < taxaErro) {
          linha['STATUS_THEOS'] = ERRO;
          linha['LOG_ERRO_THEOS'] = 'Erro simulado durante processamento';
          this.estatisticas.erros += 1;
          this._log(`Linha ${i + 1} processada com ERRO (simulado)`);
        } else {
          linha['STATUS_THEOS'] = SUCESSO;
          linha['DATA_SINCRONIZACAO'] = dayjs().format('YYYY-MM-DD HH:mm:ss');
          this.estatisticas.sucessos += 1;
          this._log(`Linha ${i + 1} processada com SUCESSO`);
        }
      }

      this.estatisticas.total_processadas += 1;
      const tempoDecorrido = Date.now() - tempoInicio;
      // store tempo if column exists
      linha['TEMPO_PROCESSAMENTO_MS'] = tempoDecorrido;
    }

    const tempoTotal = Date.now() - t0;
    this.estatisticas.tempo_total_ms = tempoTotal;

    return true;
  }

  async salvarExcel() {
    try {
      const wb = this.workbook || new ExcelJS.Workbook();
      const ws = this.worksheet || wb.addWorksheet('Log Financeiro');

      // Rebuild worksheet from header + df
      ws.eachRow((row, rowNumber) => {
        if (rowNumber > 1) row.eachCell(cell => cell.value = null);
      });

      // If header not present, write header
      if (!this.header || this.header.length === 0) {
        this.header = Object.keys(this.df[0] || {});
      }

      // Clear existing rows except header
      const existing = ws.rowCount;
      if (existing > 1) {
        for (let r = existing; r >= 2; r--) ws.spliceRows(r,1);
      }

      // Ensure header
      if (ws.getRow(1).cellCount === 0) {
        this.header.forEach((h, idx) => ws.getRow(1).getCell(idx + 1).value = h);
      }

      // Append rows
      for (const rowObj of this.df) {
        const row = this.header.map(h => rowObj[h] === undefined ? null : rowObj[h]);
        ws.addRow(row);
      }

      await wb.xlsx.writeFile(this.arquivoExcel);
      this._log(`Arquivo Excel salvo: ${this.arquivoExcel}`);
      return true;
    } catch (err) {
      this._log(`Erro ao salvar Excel: ${err}`);
      return false;
    }
  }

  obter_relatorio() {
    const taxa = this.estatisticas.total_processadas > 0 ? ((this.estatisticas.sucessos / this.estatisticas.total_processadas) * 100).toFixed(1) + '%' : '0%';
    return {
      titulo: 'RELATÓRIO DE PROCESSAMENTO X-GÊNESIS',
      data_hora: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      estatisticas: this.estatisticas,
      taxa_sucesso_percent: taxa,
      log: this.log
    };
  }
}

module.exports = SimuladorTheosRPA;
