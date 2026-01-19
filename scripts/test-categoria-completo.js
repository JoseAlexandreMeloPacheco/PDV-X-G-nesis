/**
 * Script de teste completo para funcionalidades de categorias
 * Testa criação, edição, e sincronização com o menu
 */

const { app, BrowserWindow } = require('electron');
const path = require('path');

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runTests() {
  console.log('\n🧪 ===== INICIANDO TESTES DE CATEGORIAS =====\n');
  
  // Criar janela do Electron
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, '..', 'preload.js')
    }
  });

  await win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  
  console.log('✅ Janela carregada\n');
  
  // Aguardar carregamento
  await delay(2000);
  
  // TESTE 1: Verificar se categorias são carregadas no menu
  console.log('📋 TESTE 1: Verificando categorias no menu...');
  const categoriasNoMenu = await win.webContents.executeJavaScript(`
    (async () => {
      const categoriesDiv = document.getElementById('categories');
      if (!categoriesDiv) return { ok: false, error: 'Div de categorias não encontrada' };
      
      const buttons = categoriesDiv.querySelectorAll('button');
      const categorias = Array.from(buttons).map(btn => btn.textContent);
      
      return { ok: true, categorias, total: categorias.length };
    })()
  `);
  
  if (categoriasNoMenu.ok) {
    console.log(`✅ ${categoriasNoMenu.total} categoria(s) encontrada(s) no menu:`);
    categoriasNoMenu.categorias.forEach((cat, i) => console.log(`   ${i + 1}. ${cat}`));
  } else {
    console.log(`❌ Erro: ${categoriasNoMenu.error}`);
  }
  console.log('');
  
  // TESTE 2: Criar nova categoria de teste
  console.log('📋 TESTE 2: Criando nova categoria...');
  const novaCategoriaResult = await win.webContents.executeJavaScript(`
    (async () => {
      try {
        const testId = 'cat_test_' + Date.now();
        const resultado = await window.persistencia.inserirCategoria({
          id_categoria: testId,
          nome: 'Categoria Teste',
          descricao: 'Categoria criada por teste automatizado',
          icone: '🧪'
        });
        
        // Aguardar persistência
        await new Promise(resolve => setTimeout(resolve, 300));
        
        // Verificar se foi salva
        const listaResp = await window.persistencia.listarCategorias();
        const categoriaEncontrada = listaResp.categorias?.find(c => c.id_categoria === testId);
        
        return { 
          ok: true, 
          criada: !!categoriaEncontrada,
          categoria: categoriaEncontrada,
          id: testId
        };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    })()
  `);
  
  if (novaCategoriaResult.ok && novaCategoriaResult.criada) {
    console.log(`✅ Categoria criada com sucesso!`);
    console.log(`   ID: ${novaCategoriaResult.id}`);
    console.log(`   Nome: ${novaCategoriaResult.categoria.nome}`);
    console.log(`   Ícone: ${novaCategoriaResult.categoria.icone}`);
  } else {
    console.log(`❌ Erro ao criar categoria: ${novaCategoriaResult.error || 'Não encontrada no banco'}`);
  }
  console.log('');
  
  // TESTE 3: Recarregar produtos e verificar se categoria aparece no menu
  console.log('📋 TESTE 3: Verificando se categoria aparece no menu após criação...');
  await delay(500);
  
  const menuAposRecarregar = await win.webContents.executeJavaScript(`
    (async () => {
      try {
        await carregarProdutos();
        await new Promise(resolve => setTimeout(resolve, 200));
        
        const categoriesDiv = document.getElementById('categories');
        const buttons = categoriesDiv.querySelectorAll('button');
        const categorias = Array.from(buttons).map(btn => btn.textContent);
        const temCategoriaTeste = categorias.some(c => c.includes('Teste'));
        
        return { ok: true, categorias, temCategoriaTeste };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    })()
  `);
  
  if (menuAposRecarregar.ok) {
    if (menuAposRecarregar.temCategoriaTeste) {
      console.log(`✅ Categoria "Teste" ENCONTRADA no menu!`);
    } else {
      console.log(`❌ Categoria "Teste" NÃO ENCONTRADA no menu`);
      console.log(`   Categorias disponíveis: ${menuAposRecarregar.categorias.join(', ')}`);
    }
  } else {
    console.log(`❌ Erro ao verificar menu: ${menuAposRecarregar.error}`);
  }
  console.log('');
  
  // TESTE 4: Editar categoria
  console.log('📋 TESTE 4: Editando categoria de teste...');
  const edicaoResult = await win.webContents.executeJavaScript(`
    (async () => {
      try {
        const id = '${novaCategoriaResult.id}';
        await window.persistencia.editarCategoria({
          id_categoria: id,
          nome: 'Categoria Editada',
          descricao: 'Descrição atualizada',
          icone: '✏️'
        });
        
        await new Promise(resolve => setTimeout(resolve, 300));
        
        const listaResp = await window.persistencia.listarCategorias();
        const categoriaEditada = listaResp.categorias?.find(c => c.id_categoria === id);
        
        return { ok: true, categoria: categoriaEditada };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    })()
  `);
  
  if (edicaoResult.ok && edicaoResult.categoria) {
    console.log(`✅ Categoria editada com sucesso!`);
    console.log(`   Nome: ${edicaoResult.categoria.nome}`);
    console.log(`   Ícone: ${edicaoResult.categoria.icone}`);
  } else {
    console.log(`❌ Erro ao editar: ${edicaoResult.error || 'Categoria não encontrada'}`);
  }
  console.log('');
  
  // TESTE 5: Verificar filtragem de emojis
  console.log('📋 TESTE 5: Testando filtragem de emojis...');
  const emojiFilterResult = await win.webContents.executeJavaScript(`
    (() => {
      const testes = [
        { nome: 'bebida', esperado: '🍷' },
        { nome: 'missa', esperado: '⛪' },
        { nome: 'dízimo', esperado: '💰' },
        { nome: 'batismo', esperado: '💧' },
        { nome: 'comida', esperado: '🍕' }
      ];
      
      const resultados = testes.map(teste => {
        const sugeridos = sugerirEmojis(teste.nome);
        const encontrou = sugeridos.includes(teste.esperado);
        return {
          nome: teste.nome,
          esperado: teste.esperado,
          encontrou,
          primeiros5: sugeridos.slice(0, 5)
        };
      });
      
      return { ok: true, resultados };
    })()
  `);
  
  if (emojiFilterResult.ok) {
    console.log('✅ Filtragem de emojis testada:');
    emojiFilterResult.resultados.forEach(r => {
      const status = r.encontrou ? '✅' : '❌';
      console.log(`   ${status} "${r.nome}" → esperado: ${r.esperado}, encontrou: ${r.encontrou}`);
      console.log(`      Primeiros 5: ${r.primeiros5.join(' ')}`);
    });
  } else {
    console.log('❌ Erro ao testar filtragem');
  }
  console.log('');
  
  // TESTE 6: Limpar categoria de teste
  console.log('📋 TESTE 6: Removendo categoria de teste...');
  const remocaoResult = await win.webContents.executeJavaScript(`
    (async () => {
      try {
        const id = '${novaCategoriaResult.id}';
        await window.persistencia.removerCategoria(id);
        
        await new Promise(resolve => setTimeout(resolve, 300));
        
        const listaResp = await window.persistencia.listarCategorias();
        const categoriaRemovida = !listaResp.categorias?.find(c => c.id_categoria === id);
        
        return { ok: true, removida: categoriaRemovida };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    })()
  `);
  
  if (remocaoResult.ok && remocaoResult.removida) {
    console.log('✅ Categoria de teste removida com sucesso');
  } else {
    console.log(`❌ Erro ao remover: ${remocaoResult.error || 'Categoria ainda existe'}`);
  }
  console.log('');
  
  console.log('🏁 ===== TESTES CONCLUÍDOS =====\n');
  
  // Fechar janela
  win.close();
  app.quit();
}

app.whenReady().then(runTests).catch(err => {
  console.error('❌ Erro ao executar testes:', err);
  app.quit();
});

app.on('window-all-closed', () => {
  app.quit();
});
