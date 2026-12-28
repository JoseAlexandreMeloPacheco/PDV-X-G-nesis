const path = require('path');
const SimuladorDestinoRPA = require('../src/rpa/simulador');
const Persistencia = require('../src/persistencia');

(async () => {
  // Inicializar persistência primeiro
  await Persistencia.ready;
  
  const arquivo = path.join(__dirname, '..', 'dados', 'log_financeiro.xlsx');
  const sim = new SimuladorDestinoRPA(arquivo);

  const ok = await sim.carregarExcel();
  if (!ok) {
    console.error('Falha ao carregar Excel. Verifique o caminho e o arquivo.');
    process.exit(1);
  }

  await sim.processar_vendas_pendentes();
  await sim.salvarExcel();

  const rel = sim.obter_relatorio();
  console.log('\nRelatório:');
  console.log(JSON.stringify(rel, null, 2));
})();
