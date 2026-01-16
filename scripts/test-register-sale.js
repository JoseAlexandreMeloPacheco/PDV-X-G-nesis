const Persistencia = require('../src/persistencia');

(async () => {
  try {
    console.log('Listando produtos atuais...');
    let produtos = await Persistencia.listar_produtos();
    console.log('Produtos:', produtos);

    // Se não houver produtos, criar categoria e produto de teste
    if (!produtos || produtos.length === 0) {
      console.log('Nenhum produto encontrado. Criando categoria e produto de teste...');
      await Persistencia.inserir_categoria('testcat', 'Categoria Teste');
      await Persistencia.inserir_produto('test001', 'testcat', 'Produto Teste', 9.50);
      produtos = await Persistencia.listar_produtos();
      console.log('Produtos agora:', produtos);
    }

    const produto = produtos[0];
    const vendaDados = {
      id_produto: produto.id_produto,
      id_categoria: produto.id_categoria || produto.id_categoria,
      quantidade: 2,
      valor_unitario: produto.valor_fixo || 0,
      observacoes: 'Teste automatizado',
      usuario: 'tester'
    };

    console.log('Registrando venda:', vendaDados);
    const id_venda = await Persistencia.registrar_venda(vendaDados);
    console.log('ID retornado:', id_venda);

    if (id_venda) {
      const venda = await Persistencia.obter_venda(id_venda);
      console.log('Venda registrada (do DB):', venda);
    }

    const recentes = await Persistencia.obter_vendas_recentes(5);
    console.log('Vendas recentes:', recentes);
  } catch (e) {
    console.error('Erro no teste:', e);
  }
})();
