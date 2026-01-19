// ===== SCRIPT DE DEBUG COMPLETO =====
// Cole este código no Console do DevTools (F12) do aplicativo
// Ele vai testar todo o fluxo de criação de categoria

async function debugCategorias() {
  console.log('\n🔍 ===== DEBUG DE CATEGORIAS - INÍCIO =====\n');
  
  // 1. Verificar quantas categorias existem no banco
  console.log('📋 PASSO 1: Verificando banco de dados...');
  const catsResp = await window.persistencia.listarCategorias();
  console.log('Resposta do banco:', catsResp);
  console.log('Categorias no banco:', catsResp.categorias?.length || 0);
  if (catsResp.categorias) {
    catsResp.categorias.forEach((cat, i) => {
      console.log(`  ${i + 1}. ${cat.icone} ${cat.nome} (ID: ${cat.id_categoria})`);
    });
  }
  console.log('');
  
  // 2. Verificar o que está renderizado no menu
  console.log('📋 PASSO 2: Verificando menu renderizado...');
  const categoriesDiv = document.getElementById('categories');
  if (categoriesDiv) {
    const buttons = categoriesDiv.querySelectorAll('button');
    console.log('Botões no menu:', buttons.length);
    Array.from(buttons).forEach((btn, i) => {
      console.log(`  ${i + 1}. ${btn.textContent}`);
    });
  } else {
    console.log('⚠️ Div "categories" não encontrada!');
  }
  console.log('');
  
  // 3. Criar categoria de teste
  console.log('📋 PASSO 3: Criando categoria de teste...');
  const testId = 'cat_debug_' + Date.now();
  const testNome = 'Debug Test ' + new Date().getSeconds();
  
  try {
    const createResult = await window.persistencia.inserirCategoria({
      id_categoria: testId,
      nome: testNome,
      descricao: 'Categoria de teste para debug',
      icone: '🧪'
    });
    console.log('Resultado da inserção:', createResult);
    if (!createResult.ok) {
      console.error('❌ Erro: inserção retornou ok=false');
      return;
    }
    console.log('✅ Categoria criada');
  } catch (err) {
    console.error('❌ Erro ao criar:', err);
    return;
  }
  
  // 4. Aguardar e verificar se foi salva
  console.log('⏳ Aguardando 500ms...');
  await new Promise(resolve => setTimeout(resolve, 500));
  
  console.log('📋 PASSO 4: Verificando se categoria foi salva no banco...');
  const catsResp2 = await window.persistencia.listarCategorias();
  const categoriaEncontrada = catsResp2.categorias?.find(c => c.id_categoria === testId);
  if (categoriaEncontrada) {
    console.log('✅ Categoria encontrada no banco:', categoriaEncontrada);
  } else {
    console.log('❌ Categoria NÃO encontrada no banco!');
    console.log('Categorias disponíveis:', catsResp2.categorias?.map(c => c.nome));
    return;
  }
  console.log('');
  
  // 5. Chamar carregarProdutos()
  console.log('📋 PASSO 5: Chamando carregarProdutos()...');
  await carregarProdutos();
  console.log('✅ carregarProdutos() executado');
  
  // 6. Verificar se categoria aparece no menu
  console.log('⏳ Aguardando 300ms...');
  await new Promise(resolve => setTimeout(resolve, 300));
  
  console.log('📋 PASSO 6: Verificando menu após carregarProdutos()...');
  const categoriesDiv2 = document.getElementById('categories');
  const buttons2 = categoriesDiv2.querySelectorAll('button');
  const nomesBotoes = Array.from(buttons2).map(btn => btn.textContent);
  const testEncontrado = nomesBotoes.includes(testNome);
  
  console.log('Botões atuais:', nomesBotoes);
  if (testEncontrado) {
    console.log('✅ Categoria de teste ENCONTRADA no menu!');
  } else {
    console.log('❌ Categoria de teste NÃO ENCONTRADA no menu!');
    console.log('Esperado:', testNome);
    console.log('Encontrados:', nomesBotoes);
  }
  console.log('');
  
  // 7. Verificar estrutura de dados intermediária
  console.log('📋 PASSO 7: Verificando variáveis globais...');
  console.log('productGroups keys:', Object.keys(productGroups || {}));
  console.log('categoriesList:', categoriesList);
  console.log('');
  
  // 8. Limpar categoria de teste
  console.log('📋 PASSO 8: Removendo categoria de teste...');
  try {
    await window.persistencia.removerCategoria(testId);
    console.log('✅ Categoria de teste removida');
    await new Promise(resolve => setTimeout(resolve, 500));
    await carregarProdutos();
  } catch (err) {
    console.error('⚠️ Erro ao remover:', err);
  }
  
  console.log('\n🏁 ===== DEBUG CONCLUÍDO =====\n');
  
  // Resumo final
  if (testEncontrado) {
    console.log('✅ RESULTADO: Sistema funcionando corretamente!');
    console.log('   - Categoria foi criada no banco');
    console.log('   - Categoria apareceu no menu');
  } else {
    console.log('❌ RESULTADO: Problema detectado!');
    console.log('   - Categoria foi criada no banco: ' + (categoriaEncontrada ? 'SIM' : 'NÃO'));
    console.log('   - Categoria apareceu no menu: NÃO');
    console.log('   - Possíveis causas:');
    console.log('     1. carregarProdutos() não está criando botões para todas as categorias');
    console.log('     2. Problema no mapeamento de categorias → produtos');
    console.log('     3. Categoria sem produtos pode estar sendo filtrada');
  }
  console.log('');
}

// Executar automaticamente
console.log('🚀 Iniciando debug automático em 2 segundos...');
setTimeout(debugCategorias, 2000);
