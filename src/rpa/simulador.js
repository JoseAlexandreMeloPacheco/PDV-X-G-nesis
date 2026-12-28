const ExcelJS = require('exceljs');
const { join } = require('path');
const fs = require('fs');
const dayjs = require('dayjs');
const LogFinanceiro = require('../log'); // 📊 Módulo independente para gerenciar log

class SimuladorDestinoRPA {
  constructor(arquivoExcel, onVendaProcessando = null) {
    this.arquivoExcel = arquivoExcel || LogFinanceiro.LOG_FINANCEIRO_PATH;
    this.df = null; // will hold rows as array of objects
    this.onVendaProcessando = onVendaProcessando; // Callback para notificações de progresso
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
      // 🔄 RPA AGORA CARREGA EXCLUSIVAMENTE DO LOG_FINANCEIRO.XLSX
      await LogFinanceiro.ensureLogFinanceiro();
      
      if (!fs.existsSync(this.arquivoExcel)) {
        this._log(`Arquivo não encontrado: ${this.arquivoExcel}`);
        return false;
      }

      // 🔄 Pequeno delay para garantir que o arquivo foi sincronizado recentemente
      await new Promise(resolve => setTimeout(resolve, 150));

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
      this._log(`✅ [RPA] Arquivo log_financeiro.xlsx carregado: ${rows.length} linhas`);
      return true;
    } catch (err) {
      this._log(`❌ [RPA] Erro ao carregar Excel: ${err}`);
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

    // Rastrear vendas processadas nesta execução
    const vendasProcessadasComSucesso = [];
    const vendasProcessadasComErro = [];

    const pendentes = this.df.filter(r => {
      const status = Number(r['STATUS_DESTINO'] || 0);
      return status === PENDENTE || status === 1; // Considerar STATUS_DESTINO=1 como pendente também
    });

    if (pendentes.length === 0) {
      this._log('Nenhuma venda pendente para processar');
      return true;
    }

    this._log(`Encontradas ${pendentes.length} vendas pendentes`);
    const t0 = Date.now();

    // Processar cada venda uma por uma COM notificação de progresso
    let processadas = 0;
    for (let i = 0; i < this.df.length; i++) {
      const linha = this.df[i];
      if (Number(linha['STATUS_DESTINO'] || 0) !== PENDENTE) continue;

      processadas++;
      const id_venda = linha['ID_VENDA'];
      
      // 🔔 Notificar que está processando esta venda
      if (this.onVendaProcessando) {
        this.onVendaProcessando({
          tipo: 'processando',
          id_venda,
          posicao: processadas,
          total: pendentes.length,
          mensagem: `Lançando ${processadas}/${pendentes.length}: ${linha['PRODUTO'] || 'Produto desconhecido'}`
        });
      }

      // Simular delay de processamento (como se fosse comunicação com servidor)
      await new Promise(resolve => setTimeout(resolve, 500));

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
        linha['STATUS_DESTINO'] = ERRO;
        linha['LOG_ERRO_DESTINO'] = logErro;
        this.estatisticas.erros += 1;
        vendasProcessadasComErro.push(linha);
        this._log(`Linha ${i + 1} falhou validação: ${logErro}`);
        
        // Notificar erro
        if (this.onVendaProcessando) {
          this.onVendaProcessando({
            tipo: 'erro',
            id_venda,
            posicao: processadas,
            total: pendentes.length,
            mensagem: `Erro ao lançar: ${logErro}`
          });
        }
      } else {
        // Simulate processing success (simple random error simulation)
        const taxaErro = 0.05;
        if (Math.random() < taxaErro) {
          linha['STATUS_DESTINO'] = ERRO;
          linha['LOG_ERRO_DESTINO'] = 'Erro simulado durante processamento';
          this.estatisticas.erros += 1;
          vendasProcessadasComErro.push(linha);
          this._log(`Linha ${i + 1} processada com ERRO (simulado)`);
          
          // Notificar erro
          if (this.onVendaProcessando) {
            this.onVendaProcessando({
              tipo: 'erro',
              id_venda,
              posicao: processadas,
              total: pendentes.length,
              mensagem: 'Erro simulado durante processamento'
            });
          }
        } else {
          linha['STATUS_DESTINO'] = SUCESSO;
          linha['DATA_SINCRONIZACAO'] = dayjs().format('YYYY-MM-DD HH:mm:ss');
          this.estatisticas.sucessos += 1;
          vendasProcessadasComSucesso.push(linha);
          this._log(`Linha ${i + 1} processada com SUCESSO`);
          
          // 🔔 Notificar sucesso
          if (this.onVendaProcessando) {
            this.onVendaProcessando({
              tipo: 'sucesso',
              id_venda,
              posicao: processadas,
              total: pendentes.length,
              mensagem: `✅ Lançada: ${linha['PRODUTO'] || 'Produto desconhecido'}`
            });
          }
        }
      }

      this.estatisticas.total_processadas += 1;
      const tempoDecorrido = Date.now() - tempoInicio;
      // store tempo if column exists
      linha['TEMPO_PROCESSAMENTO_MS'] = tempoDecorrido;
    }

    const tempoTotal = Date.now() - t0;
    this.estatisticas.tempo_total_ms = tempoTotal;

    // Chamar atualização do banco após processamento
    await this.atualizarBancoDeDados(vendasProcessadasComSucesso, vendasProcessadasComErro);

    return true;
  }

  async salvarExcel() {
    try {
      // 🔄 SALVAR APENAS O LOG_FINANCEIRO.XLSX
      // O banco_dados.xlsx não é mais atualizado pelo RPA
      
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
      this._log(`✅ [RPA] Log financeiro salvo: ${this.arquivoExcel}`);
      return true;
    } catch (err) {
      this._log(`❌ [RPA] Erro ao salvar log: ${err}`);
      return false;
    }
  }

  async atualizarBancoDeDados(vendasProcessadasComSucesso = [], vendasProcessadasComErro = []) {
    if (!this.df) {
      this._log('Nenhum dado carregado para atualizar o banco de dados');
      return false;
    }

    try {
      // 🔄 RPA AGORA ATUALIZA APENAS O LOG_FINANCEIRO.XLSX
      // Não há mais sincronização com banco_dados.xlsx
      
      for (const venda of vendasProcessadasComSucesso) {
        const idVenda = venda['ID_VENDA'];
        if (!idVenda) {
          this._log(`ID_VENDA não encontrado para venda processada com sucesso, pulando`);
          continue;
        }
        
        // Usar módulo de log para atualizar status
        await LogFinanceiro.marcarComoLancada(idVenda);
        this._log(`✅ [RPA] Venda ${idVenda} marcada como lançada no log`);

        // Atualizar no DataFrame para manter sincronia com Excel
        const linhaExcel = this.df.find(row => row['ID_VENDA'] === idVenda);
        if (linhaExcel) {
          linhaExcel['STATUS_LANCADO'] = 1;
          linhaExcel['STATUS'] = 'LANÇADO';
          linhaExcel['STATUS_DESTINO'] = 2;
          linhaExcel['DATA_SINCRONIZACAO'] = venda['DATA_SINCRONIZACAO'];
        }
      }

      for (const venda of vendasProcessadasComErro) {
        const idVenda = venda['ID_VENDA'];
        if (!idVenda) {
          this._log(`ID_VENDA não encontrado para venda processada com erro, pulando`);
          continue;
        }
        
        // Usar módulo de log para marcar erro
        await LogFinanceiro.marcarComoErro(idVenda, venda['LOG_ERRO_DESTINO']);
        this._log(`⚠️ [RPA] Venda ${idVenda} marcada com erro no log`);
        
        // Atualizar no DataFrame
        const linhaExcel = this.df.find(row => row['ID_VENDA'] === idVenda);
        if (linhaExcel) {
          linhaExcel['LOG_ERRO_DESTINO'] = venda['LOG_ERRO_DESTINO'];
          linhaExcel['STATUS'] = 'ERRO';
        }
      }

      this._log(`✅ [RPA] Log atualizado: ${vendasProcessadasComSucesso.length} lançadas, ${vendasProcessadasComErro.length} com erro`);
      return true;
    } catch (err) {
      this._log(`❌ [RPA] Erro ao atualizar log: ${err}`);
      return false;
    }
  }

  // ⚠️ MÉTODO REMOVIDO - RPA NÃO SINCRONIZA MAIS COM BANCO_DADOS.XLSX
  // O RPA trabalha exclusivamente com log_financeiro.xlsx
  async sincronizarComBancoDados(vendasProcessadasComSucesso = [], vendasProcessadasComErro = []) {
    this._log('[RPA] ⚠️ sincronizarComBancoDados() está deprecated - RPA trabalha apenas com log_financeiro.xlsx');
    return true; // Manter compatibilidade mas não fazer nada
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

module.exports = SimuladorDestinoRPA;
