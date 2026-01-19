const quantidadeInput = document.getElementById('quantidade');
const valorInput = document.getElementById('valorUnitario');
const observacoesInput = document.getElementById('observacoes');
const btnRegistrar = document.getElementById('btnRegistrar');
const btnSimular = document.getElementById('btnSimular');
const status = document.getElementById('status');
const vendasRecentesDiv = document.getElementById('recentSalesContent');
const categoriesDiv = document.getElementById('categories');
const productsGrid = document.getElementById('productsGrid');
const selectedProductDiv = document.getElementById('selectedProduct');

let allProducts = [];
let currentCategory = null;
let selectedProduct = null;
let productGroups = {};
let categoriesList = [];
let cart = [];
let allCategories = [];

const cartItemsDiv = document.getElementById('cartItems');
const cartTotalDiv = document.getElementById('cartTotal');
const cartBadge = document.getElementById('cartBadge');
const btnCheckout = document.getElementById('btnCheckout');

// Controle de debounce para evitar múltiplas atualizações simultâneas
let atualizacaoPendente = null;
let ultimaAtualizacao = 0;
const DEBOUNCE_MS = 2000; // Aguardar 2 segundos antes de atualizar novamente

// Função de atualização com debounce (evita piscar a tela)
async function atualizarDadosSilencioso() {
  const agora = Date.now();
  
  // Se atualizou recentemente, agendar próxima atualização
  if (agora - ultimaAtualizacao < DEBOUNCE_MS) {
    if (!atualizacaoPendente) {
      atualizacaoPendente = setTimeout(async () => {
        atualizacaoPendente = null;
        await atualizarDadosSilencioso();
      }, DEBOUNCE_MS);
    }
    return;
  }
  
  ultimaAtualizacao = agora;
  
  // Atualizar apenas vendas recentes e resumo (sem recarregar produtos)
  await carregarVendasRecentes();
  await atualizarResumoVendas();
}

// Listener para atualizações automáticas do banco (silencioso, sem mensagens)
window.electronAPI.on('banco-atualizado', async () => {
  console.log('🔄 Banco atualizado externamente');
  await atualizarDadosSilencioso();
});

// Listener para mudanças na persistência (vendas registradas/removidas)
window.electronAPI.on('persistencia:db-changed', async () => {
  console.log('📁 Persistência alterada');
  await atualizarDadosSilencioso();
});

// 🔔 Listener para notificação de arquivo alterado externamente (sincronização)
window.electronAPI.on('sincronizacao:arquivo-alterado', async (dados) => {
  console.log('📂 Arquivo alterado:', dados.arquivo);
  await atualizarDadosSilencioso();
});

// 🔔 Listener para progresso do RPA em tempo real
window.electronAPI.on('rpa:venda-processando', (progress) => {
  console.log('📊 RPA Progress:', progress);
  const { tipo, id_venda, posicao, total, mensagem } = progress;
  
  if (tipo === 'processando' || tipo === 'sucesso' || tipo === 'erro') {
    if (tipo === 'processando') {
      // Marcar venda como sendo processada
      vendasProcessando.set(id_venda, { tipo, mensagem });
    } else if (tipo === 'sucesso') {
      // Remover do processamento quando sucesso
      vendasProcessando.delete(id_venda);
    } else if (tipo === 'erro') {
      // Remover do processamento em caso de erro
      vendasProcessando.delete(id_venda);
    }
    
    // Atualizar a venda na UI
    const itemElement = document.querySelector(`#recent-item-${id_venda}`);
    if (itemElement) {
      const statusElement = itemElement.querySelector('.status-lancamento');
      if (statusElement) {
        if (tipo === 'processando') {
          statusElement.className = 'status-lancamento status-processando';
          statusElement.innerHTML = `⚙️ ${mensagem}`;
        } else if (tipo === 'sucesso') {
          statusElement.className = 'status-lancamento status-lancado';
          statusElement.innerHTML = `✅ Lançado`;
        } else if (tipo === 'erro') {
          statusElement.className = 'status-lancamento status-erro';
          statusElement.innerHTML = `❌ Erro ao lançar`;
        }
      }
    }
    
    // Mostrar progresso no console/status
    if (status) {
      status.textContent = `🤖 RPA: ${mensagem} (${posicao}/${total})`;
    }
  }
});

// 🎯 Listener para conclusão do processamento do RPA
window.electronAPI.on('rpa:processamento-concluido', async (resultado) => {
  console.log('✅ [LISTENER] Processamento RPA concluído!', resultado);
  vendasProcessando.clear(); // Limpar mapa de processamento
  
  // Aguardar sincronização dos arquivos
  await new Promise(resolve => setTimeout(resolve, 800));
  
  // Recarregar dados NA ORDEM CORRETA
  console.log('🔄 [LISTENER] Recarregando dados após conclusão do RPA...');
  
  // 1. Vendas recentes
  await carregarVendasRecentes();
  
  // 2. Resumo (recalcula baseado nos status)
  await atualizarResumoVendas();
  
  // 3. Produtos
  await carregarProdutos();
  
  // Mostrar resultado detalhado
  if (resultado && resultado.sucesso !== undefined) {
    if (status) {
      status.textContent = `✅ RPA concluído! ${resultado.sucesso} lançadas, ${resultado.erro || 0} erros`;
      setTimeout(() => { if (status) status.textContent = ''; }, 5000);
    }
  } else {
    if (status) {
      status.textContent = '✅ RPA concluído! Dados sincronizados.';
      setTimeout(() => { if (status) status.textContent = ''; }, 3000);
    }
  }
});

// Função para mostrar modal de input
function showInputModal(title, placeholder = '') {
  return new Promise((resolve) => {
    const modal = document.getElementById('inputModal');
    const titleEl = document.getElementById('inputModalTitle');
    const inputEl = document.getElementById('inputModalField');
    const okBtn = document.getElementById('inputModalOk');
    const cancelBtn = document.getElementById('inputModalCancel');
    const closeBtn = document.getElementById('closeInputModal');

    titleEl.textContent = title;
    inputEl.placeholder = placeholder;
    inputEl.value = '';

    modal.style.display = 'flex';

    const closeModal = (value) => {
      modal.style.display = 'none';
      resolve(value);
    };

    okBtn.onclick = () => closeModal(inputEl.value);
    cancelBtn.onclick = () => closeModal(null);
    closeBtn.onclick = () => closeModal(null);

    inputEl.focus();
  });
}

function formatPrice(v) { return Number(v || 0).toFixed(2); }

function addToCart(item) {
  cart.push(item);
  updateCartUI();
}

function removeFromCart(index) {
  cart.splice(index, 1);
  updateCartUI();
}

function clearCart() {
  cart = [];
  updateCartUI();
}

function updateCartUI() {
  cartBadge.textContent = cart.length;
  if (cart.length === 0) {
    cartItemsDiv.innerHTML = `
      <div class="empty-cart">
        <div class="empty-icon">🛒</div>
        <p>Carrinho vazio</p>
      </div>
    `;
    cartTotalDiv.textContent = 'R$ 0,00';
    return;
  }

  let total = 0;
  let html = '';
  cart.forEach((item, index) => {
    const subtotal = item.quantidade * item.valor_unitario;
    total += subtotal;
    html += `
      <div class="cart-item">
        <div class="cart-item-info">
          <strong>${item.produto_nome}</strong>
          <small>${item.quantidade} x R$ ${formatPrice(item.valor_unitario)}</small>
        </div>
        <div class="cart-item-actions">
          <span>R$ ${formatPrice(subtotal)}</span>
          <button onclick="removeFromCart(${index})" class="remove-btn">✕</button>
        </div>
      </div>
    `;
  });
  cartItemsDiv.innerHTML = html;
  cartTotalDiv.textContent = `R$ ${formatPrice(total)}`;
}

function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
}

async function carregarProdutos() {
  console.log('Função carregarProdutos chamada');
  if (status) status.textContent = 'Carregando produtos...';
  
  // Carregar categorias E produtos
  const catsResp = await window.persistencia.listarCategorias();
  const prodsResp = await window.persistencia.listarProdutos();
  
  if (!prodsResp.ok) {
    if (status) status.textContent = 'Erro ao listar produtos: ' + prodsResp.error;
    return;
  }

  allProducts = prodsResp.produtos || [];
  const categorias = catsResp.ok ? catsResp.categorias || [] : [];
  allCategories = categorias;

  // Criar mapa de categorias por ID para referência rápida
  const categoriasMap = {};
  categorias.forEach(cat => {
    categoriasMap[cat.id_categoria] = cat;
  });

  // Agrupar produtos por categoria
  const groups = {};
  
  // Primeiro, adicionar todas as categorias (mesmo que vazias)
  categorias.forEach(cat => {
    groups[cat.nome] = [];
  });
  
  // Depois, adicionar os produtos às suas categorias
  allProducts.forEach(p => {
    const categoria = categoriasMap[p.id_categoria];
    const cat = categoria ? categoria.nome : (p.categoria_nome || p.id_categoria || 'Outros');
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(p);
  });

  // Render categories
  categoriesDiv.innerHTML = '';
  console.log('🎨 Renderizando categorias no menu principal:', allCategories.length);
  allCategories.forEach((cat, idx) => {
    console.log(`  📁 Categoria: ${cat.nome}, Ícone: ${cat.icone}, Tipo: ${cat.icone && cat.icone.match(/\.(png|jpg|jpeg|svg)$/i) ? 'IMAGEM' : 'EMOJI'}`);
    const card = document.createElement('div');
    card.className = 'category-card' + (idx === 0 ? ' active' : '');
    card.dataset.idx = String(idx);
    card.tabIndex = 0;

    const iconDiv = document.createElement('div');
    iconDiv.className = 'icon';
    const isImage = cat.icone && cat.icone.match(/\.(png|jpg|jpeg|svg)$/i);
    if (isImage) {
      const img = document.createElement('img');
      img.src = `assets/${encodeURI(cat.icone)}`;
      img.style.width = '100px';
      img.style.height = '100px';
      img.style.objectFit = 'contain';
      console.log(`    ✅ Criando tag <img> com src: assets/${encodeURI(cat.icone)}`);
      img.onerror = () => {
        console.error(`    ❌ ERRO ao carregar imagem: assets/${encodeURI(cat.icone)}`);
        iconDiv.innerHTML = cat.icone || '📁';
        iconDiv.style.fontSize = '220px';
      };
      img.onload = () => {
        console.log(`    ✅ Imagem carregada com sucesso: assets/${encodeURI(cat.icone)}`);
      };
      iconDiv.appendChild(img);
    } else {
      console.log(`    📝 Usando emoji/texto: ${cat.icone || '📁'}`);
      iconDiv.innerHTML = cat.icone || '📁';
      iconDiv.style.fontSize = '220px';
    }

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = cat.nome;

    card.appendChild(iconDiv);
    card.appendChild(name);

    card.addEventListener('click', () => {
      currentCategory = cat.nome; renderProducts(groups[cat.nome] || []);
      Array.from(categoriesDiv.children).forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      document.getElementById('categoryTitle').textContent = cat.nome;
      showPage('page-items');
    });
    card.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); card.click(); } });

    // Positioning logic for grid layout
    const row = Math.floor(idx / 7);
    const col = idx % 7;
    card.style.gridRow = row + 1;
    card.style.gridColumn = col + 1;

    categoriesDiv.appendChild(card);
  });

  productGroups = groups;
  categoriesList = allCategories.map(cat => cat.nome);

  // Default first category
  const firstCat = allCategories[0];
  if (firstCat) {
    currentCategory = firstCat.nome;
    renderProducts(groups[firstCat.nome] || []);
  }

  if (status) status.textContent = 'Pronto';
}

function filterAndRender() {
  if (!currentCategory) {
    // render all groups flattened
    let items = allProducts.slice();
    renderProducts(items);
    return;
  }
  const items = (productGroups[currentCategory] || []);
  renderProducts(items);
}

function renderProducts(products) {
  productsGrid.innerHTML = '';
  products.forEach(p => {
    const card = document.createElement('div');
    card.className = 'product-card';

    const img = document.createElement('img');
    img.className = 'icon';
    // choose icon path: prefer p.icone as filename, otherwise fallback to default
    const maybe = p.icone || '';
    if (maybe && (maybe.endsWith('.svg') || maybe.endsWith('.png') || maybe.endsWith('.jpg') || maybe.endsWith('.jpeg'))) {
      // try local asset first, then fallback to original Python project assets using onerror
      img.src = `assets/${maybe}`;
      img.onerror = () => { img.onerror = null; img.src = `../../Nova pasta/PDV novo/assets/${maybe}` };
    } else {
      img.src = 'assets/default-product.svg';
    }

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = p.nome;

    const price = document.createElement('div');
    price.className = 'price';
    price.textContent = 'R$ ' + formatPrice(p.valor_fixo || p.valor || 0);

    card.appendChild(img);
    card.appendChild(name);
    card.appendChild(price);

    card.tabIndex = 0;
    card.addEventListener('click', () => selectProductCard(card, p));
    card.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectProductCard(card, p); } });
    function selectProductCard(cardEl, prod) {
      // mark selected visually
      Array.from(productsGrid.children).forEach(c => c.classList.remove('selected'));
      cardEl.classList.add('selected');
      selectedProduct = prod;
      const iconFile = (prod.icone&& (prod.icone.endsWith('.svg')||prod.icone.endsWith('.png')||prod.icone.endsWith('.jpg')||prod.icone.endsWith('.jpeg'))) ? ('assets/'+prod.icone) : 'assets/default-product.svg';
      const fallback = (prod.icone && (prod.icone.endsWith('.svg')||prod.icone.endsWith('.png')||prod.icone.endsWith('.jpg')||prod.icone.endsWith('.jpeg'))) ? `../../Nova pasta/PDV novo/assets/${prod.icone}` : '';
      const onerr = fallback ? ` onerror="this.onerror=null;this.src='${fallback}'"` : '';
      const imgTag = `<img src="${iconFile}" alt="icon"${onerr} />`;
      selectedProductDiv.innerHTML = `${imgTag} ${prod.categoria_nome || ''} — <b>${prod.nome}</b> — R$ ${formatPrice(prod.valor_fixo || prod.valor || 0)}`;
      quantidadeInput.value = 1;
      valorInput.value = prod.valor_fixo || prod.valor || 0;
      quantidadeInput.focus();
      showPage('page-checkout');
    }

    productsGrid.appendChild(card);
  });
}

// Mapa para rastrear vendas sendo processadas pelo RPA
const vendasProcessando = new Map();

async function carregarVendasRecentes() {
  vendasRecentesDiv.textContent = 'Carregando...';
  console.log('📥 [CARREGARVENDASRECENTES] Solicitando últimas 10 vendas do backend...');
  const resp = await window.persistencia.listarVendasRecentes(10);
  console.log('📤 [CARREGARVENDASRECENTES] Resposta recebida:', resp);
  
  if (!resp.ok) {
    vendasRecentesDiv.textContent = 'Erro: ' + resp.error;
    updateRecentSalesHeader(0);
    console.error('❌ [CARREGARVENDASRECENTES] Erro:', resp.error);
    return;
  }

  vendasRecentesDiv.innerHTML = '';
  if (!resp.vendas || resp.vendas.length === 0) {
    vendasRecentesDiv.textContent = 'Sem vendas recentes';
    updateRecentSalesHeader(0);
    console.log('ℹ️ [CARREGARVENDASRECENTES] Nenhuma venda recente encontrada');
    return;
  }
  
  console.log(`📊 [CARREGARVENDASRECENTES] Renderizando ${resp.vendas.length} vendas`);
  updateRecentSalesHeader(resp.vendas.length);
  resp.vendas.forEach(v => {
    // ✅ STATUS VINDO DO LOG_FINANCEIRO.XLSX
    // STATUS_LANCADO = 1 significa que o RPA já processou e lançou a venda
    // STATUS_LANCADO = 0 significa que está pendente de lançamento
    const statusLancado = Number(v.status_lancado) === 1;
    
    // Verificar se está sendo processada
    const estaProcessando = vendasProcessando.has(v.id_venda);
    
    let statusIcon, statusText, statusClass;
    if (estaProcessando) {
      statusIcon = '⚙️';
      statusText = 'Lançando...';
      statusClass = 'status-processando';
    } else if (statusLancado) {
      statusIcon = '✅';
      statusText = 'Lançado';
      statusClass = 'status-lancado';
    } else {
      statusIcon = '⏳';
      statusText = 'Pendente';
      statusClass = 'status-pendente';
    }
    
    const item = document.createElement('div');
    item.className = 'recent-item';
    item.id = `recent-item-${v.id_venda}`;
    item.innerHTML = `
      <div class="recent-item-content">
        <div class="venda-info">
          ${v.data_hora} — <b>${v.produto_nome||v.produto}</b> x ${v.quantidade} — R$ ${Number(v.valor_subtotal).toFixed(2)}
        </div>
        <div class="status-lancamento ${statusClass}" data-venda-id="${v.id_venda}">
          ${statusIcon} ${statusText}
        </div>
      </div>
      <button onclick="removerItemVenda('${v.id_venda}')" class="remove-recent-btn" title="Remover item">✕</button>
    `;
    vendasRecentesDiv.appendChild(item);
  });
}

function updateRecentSalesHeader(count) {
  const header = document.querySelector('.recent-sales-header h3');
  if (count > 0) {
    header.innerHTML = `📋 Vendas Recentes (${count})`;
  } else {
    header.innerHTML = '📋 Vendas Recentes';
  }
}

async function removerItemVenda(id_venda) {
  if (!confirm('🗑️ Tem certeza que deseja remover este item da venda?')) return;
  
  try {
    const resp = await window.persistencia.removerVenda(id_venda);
    if (resp.ok) {
      // Recarregar vendas recentes
      await carregarVendasRecentes();
      // Atualizar resumo de vendas se estiver visível
      await atualizarResumoVendas();
      if (status) status.textContent = 'Item removido com sucesso!';
    } else {
      if (status) status.textContent = 'Erro ao remover item: ' + (resp.error || 'Erro desconhecido');
    }
  } catch (e) {
    console.error('Erro ao remover item da venda:', e);
    if (status) status.textContent = 'Erro ao remover item da venda';
  }
}

btnRegistrar.addEventListener('click', async () => {
  if (!selectedProduct) { if (status) status.textContent = 'Selecione um produto clicando em um card.'; return; }
  const id_produto = selectedProduct.id_produto;
  const quantidade = Number(quantidadeInput.value || 1);
  const valor_unitario = Number(valorInput.value || selectedProduct.valor_fixo || 0);
  const observacoes = observacoesInput.value || '';

  if (!Number.isInteger(quantidade) || quantidade <= 0) { if (status) status.textContent = 'Quantidade inválida'; return; }

  const cartItem = {
    id_produto,
    id_categoria: selectedProduct.id_categoria,
    categoria_nome: selectedProduct.categoria_nome,
    produto_nome: selectedProduct.nome,
    quantidade,
    valor_unitario,
    observacoes,
    usuario: 'operador'
  };

  addToCart(cartItem);
  if (status) status.textContent = 'Item adicionado ao carrinho';

  // Clear inputs
  quantidadeInput.value = 1;
  valorInput.value = selectedProduct.valor_fixo || 0;
  observacoesInput.value = '';

  // Voltar para a página de categorias
  showPage('page-categories');
});

btnSimular.addEventListener('click', async () => {
  // 🤖 BOTÃO RPA - Sincronizar com resumo de vendas
  console.log('🤖 Iniciando RPA via botão...');
  
  if (status) status.textContent = '🤖 Iniciando lançamento RPA...';
  
  // Desabilitar botão durante processamento
  btnSimular.disabled = true;
  btnSimular.style.opacity = '0.6';
  
  try {
    // Forçar sincronização antes de iniciar
    console.log('🔄 Forçando sincronização de arquivos...');
    await window.sincronizacao.forcarSync().catch(e => {
      console.warn('⚠️ Erro ao forçar sync (não crítico):', e);
    });
    
    const r = await window.simulador.run();
    
    if (!r.ok) {
      console.error('❌ Erro no RPA:', r.error);
      if (status) status.textContent = '❌ Erro no RPA: ' + r.error;
      return;
    }
    
    // Mostrar resultado do processamento
    const rel = r.rel || {};
    const sucesso = rel.sucesso || 0;
    const erro = rel.erro || 0;
    const total = rel.total || 0;
    
    console.log(`✅ RPA concluído: ${sucesso}/${total} sucesso, ${erro} erros`);
    
    if (total === 0) {
      if (status) status.textContent = '✅ Nenhuma venda pendente para lançar';
    } else {
      if (status) status.textContent = `✅ RPA concluído: ${sucesso} lançadas, ${erro} erros`;
    }
    
    // 🔄 IMPORTANTE: Recarregar dados NA ORDEM CORRETA
    // 1. Carregue recentes (atualiza lista de vendas)
    // 2. Depois atualizar resumo (recalcula baseado no que foi marcado como lançado)
    // 3. Depois recarregar produtos (atualiza categorias)
    
    console.log('🔄 Recarregando dados após RPA...');
    
    // Aguardar um pouco para garantir que os arquivos foram salvos
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Recarregar vendas recentes primeiro
    await carregarVendasRecentes();
    console.log('✅ Vendas recentes recarregadas');
    
    // Forçar recálculo do resumo
    await atualizarResumoVendas();
    console.log('✅ Resumo de vendas recalculado');
    
    // Recarregar produtos
    await carregarProdutos();
    console.log('✅ Produtos recarregados');
    
  } catch (e) {
    console.error('❌ Erro inesperado no RPA:', e);
    if (status) status.textContent = '❌ Erro inesperado no RPA';
  } finally {
    // Reabilitar botão
    btnSimular.disabled = false;
    btnSimular.style.opacity = '1';
    
    // Limpar status após alguns segundos
    setTimeout(() => { 
      if (status && status.textContent.includes('RPA')) {
        status.textContent = ''; 
      }
    }, 5000);
  }
});

btnCheckout.addEventListener('click', async () => {
  if (cart.length === 0) {
    if (status) status.textContent = 'Carrinho vazio';
    return;
  }

  if (status) status.textContent = 'Finalizando vendas...';

  let successCount = 0;
  let errors = [];

  for (const item of cart) {
    try {
      const resp = await window.persistencia.registrarVenda(item);
      if (resp.ok && resp.id) {
        successCount++;
      } else {
        errors.push(`Erro em ${item.produto_nome}: ${resp.error}`);
      }
    } catch (e) {
      errors.push(`Erro em ${item.produto_nome}: ${e.message}`);
    }
  }

  clearCart();

  if (errors.length === 0) {
    if (status) status.textContent = `${successCount} venda(s) finalizada(s) com sucesso`;
  } else {
    if (status) status.textContent = `Finalizado com erros: ${successCount} sucesso(s), ${errors.length} erro(s)`;
    console.error('Erros na finalização:', errors);
  }

  carregarVendasRecentes();
});

// Wire back buttons
document.getElementById('btnBackToCategories').addEventListener('click', () => showPage('page-categories'));
document.getElementById('btnBackToItems').addEventListener('click', () => showPage('page-items'));

// Wire header buttons
document.getElementById('btnManageCategories').addEventListener('click', () => {
  document.getElementById('manageCategoriesModal').style.display = 'flex';
  carregarGerenciamento();
});

document.getElementById('btnAtualizarBanco').addEventListener('click', async () => {
  if (status) status.textContent = 'Atualizando dados do banco...';
  await carregarProdutos();
  await carregarVendasRecentes();
  await atualizarResumoVendas();
  if (status) status.textContent = 'Dados atualizados com sucesso!';
  setTimeout(() => { if (status) status.textContent = ''; }, 3000);
});

// Wire modal close buttons
document.getElementById('closeSalesSummaryModal').addEventListener('click', () => {
  document.getElementById('salesSummaryModal').style.display = 'none';
});

document.getElementById('closeManageModal').addEventListener('click', () => {
  document.getElementById('manageCategoriesModal').style.display = 'none';
});

// Close modals when clicking overlay
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      overlay.parentElement.style.display = 'none';
    }
  });
});



// Toggle para vendas recentes
document.getElementById('toggleRecentSales').addEventListener('click', (e) => {
  e.stopPropagation();
  toggleRecentSales();
});

document.querySelector('.recent-sales-header').addEventListener('click', () => {
  toggleRecentSales();
});

function toggleRecentSales() {
  const content = document.getElementById('recentSalesContent');
  const btn = document.getElementById('toggleRecentSales');
  
  if (content.classList.contains('collapsed')) {
    content.classList.remove('collapsed');
    btn.textContent = '▲';
  } else {
    content.classList.add('collapsed');
    btn.textContent = '▼';
  }
}

window.addEventListener('DOMContentLoaded', async () => {
  await carregarProdutos();
  await carregarVendasRecentes();
  updateCartUI();
  // Inicialmente colapsar vendas recentes
  document.getElementById('recentSalesContent').classList.add('collapsed');
  document.getElementById('toggleRecentSales').textContent = '▼';
});

// Keyboard shortcuts and quick interactions
document.addEventListener('keydown', (e) => {
  // Enter: register (when inputs/buttons are focused)
  if (e.key === 'Enter') {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'BUTTON' || tag === 'DIV') {
      e.preventDefault();
      btnRegistrar.click();
      return;
    }
  }

  // Escape: clear selection
  if (e.key === 'Escape') {
    selectedProduct = null;
    selectedProductDiv.textContent = 'Nenhum produto selecionado';
    Array.from(productsGrid.children).forEach(c => c.classList.remove('selected'));
    return;
  }

  // Ctrl/Cmd+S => simulador
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    btnSimular.click();
    return;
  }

  // +/- to change quantity
  if (e.key === '+' || (e.key === '=' && e.shiftKey)) {
    const q = Number(quantidadeInput.value || 0) || 0; quantidadeInput.value = Math.max(1, q + 1); quantidadeInput.focus();
  }
  if (e.key === '-') {
    const q = Number(quantidadeInput.value || 0) || 0; quantidadeInput.value = Math.max(1, q - 1); quantidadeInput.focus();
  }
});

// ===== GERENCIAR CATEGORIAS =====
const manageCategoriesModal = document.getElementById('manageCategoriesModal');
const manageBtn = document.getElementById('btnManageCategories');
const manageCategoriesContent = document.getElementById('manageCategoriesContent');
let activeCategoryId = null;

// Mapeamento de palavras-chave para emojis relacionados
const EMOJI_KEYWORDS = {
  'comida': ['🍕','🍔','🍟','🌭','🍿','🥗','🍝','🍜','🍲','🍱','🥘','🍛'],
  'bebida': ['🍷','🍺','🍻','🥂','🍾','🧃','🥤','☕','🍵','🧋','🥛','🍼'],
  'missa': ['⛪','🕌','⛩️','🛕','✝️','☦️','🕎','☪️','🙏','📿','🕯️'],
  'religioso': ['⛪','✝️','☦️','📿','🙏','👼','🕊️','☪️','🕎','🛐','⛩️'],
  'dízimo': ['💰','💵','💴','💶','💷','🪙','💸','💳','💲'],
  'doação': ['🎁','🎀','💝','🎊','🎉','🤝','💖','❤️','💗'],
  'batismo': ['💧','💦','🌊','👶','🍼','🧴'],
  'eucaristia': ['🍷','🍞','⛪','✝️','🕯️','📿'],
  'crisma': ['👑','✨','🕊️','⛪','🙏','📿'],
  'matrimônio': ['💍','💒','👰','🤵','💑','💕','❤️','🎊'],
  'casamento': ['💍','💒','👰','🤵','💑','💕','❤️','🎊'],
  'artigo': ['📦','📁','📂','🛍️','🏪','🏬'],
  'produto': ['📦','📁','📂','🛍️','🏪','🏬'],
  'loja': ['🏪','🏬','🛍️','🛒','💰','💳'],
  'escola': ['🏫','📚','✏️','📝','🎓','📖','🖊️'],
  'saúde': ['⚕️','🏥','💊','💉','🩺','🌡️','🔬'],
  'esporte': ['⚽','🏀','🏈','⚾','🎾','🏐','🏉','⛳'],
  'música': ['🎵','🎶','🎼','🎹','🎸','🎤','🎧','🎺'],
  'livro': ['📚','📖','📕','📗','📘','📙','📔','📓'],
  'carro': ['🚗','🚕','🚙','🚌','🚎','🏎️','🚓'],
  'casa': ['🏠','🏡','🏘️','🏚️','🏗️','🏢','🏬'],
  'animais': ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼'],
  'flores': ['🌹','🌺','🌻','🌷','🌸','💐','🏵️','🌼'],
  'fruta': ['🍇','🍈','🍉','🍊','🍋','🍌','🍍','🥭'],
  'legume': ['🥬','🥦','🥒','🌽','🥕','🍅','🫑'],
  'festa': ['🎉','🎊','🎈','🎁','🎀','🎂','🍰','🧁'],
  'natal': ['🎄','🎅','🤶','🎁','⛄','❄️','🔔','⭐'],
  'páscoa': ['🐰','🥚','🐣','🌷','🌸','🍫'],
  'halloween': ['🎃','👻','🦇','🕷️','🕸️','💀','🧛'],
  'coração': ['❤️','💕','💖','💗','💓','💞','💘','💝'],
  'estrela': ['⭐','🌟','✨','💫','🌠','⚡'],
  'sol': ['☀️','🌞','🌝','🌛','🌜','🌚','🌕'],
  'lua': ['🌙','🌛','🌜','🌚','🌕','🌖','🌗'],
  'tempo': ['⏰','⏱️','⏲️','⌚','🕐','🕑','🕒'],
  'dinheiro': ['💰','💵','💴','💶','💷','🪙','💸','💳'],
  'telefone': ['📱','📞','☎️','📲','📟'],
  'computador': ['💻','🖥️','⌨️','🖱️','🖨️'],
  'ferramentas': ['🔧','🔨','⚒️','🛠️','⛏️','🪓','🔩'],
  'médico': ['⚕️','🏥','💊','💉','🩺','👨‍⚕️','👩‍⚕️']
};

const EMOJI_OPTIONS = [
  // Smileys & Pessoas
  '😀','😃','😄','😁','😆','😅','😂','🤣','😊','😇','🙂','🙃','😉','😌','😍','🥰','😘','😗','😙','😚','😋','😛','😝','😜','🤪','🤨','🧐','🤓','😎','🥸','🤩','🥳','😏','😒','😞','😔','😟','😕','🙁','☹️','😣','😖','😫','😩','🥺','😢','😭','😤','😠','😡','🤬','🤯','😳','🥵','🥶','😱','😨','😰','😥','😓','🤗','🤔','🤭','🤫','🤥','😶','😐','😑','😬','🙄','😯','😦','😧','😮','😲','🥱','😴','🤤','😪','😵','🤐','🥴','🤢','🤮','🤧','😷','🤒','🤕',
  '🤑','🤠','😈','👿','👹','👺','🤡','💩','👻','💀','☠️','👽','👾','🤖','🎃','😺','😸','😹','😻','😼','😽','🙀','😿','😾',
  // Gestos & Mãos
  '👋','🤚','🖐️','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍️','💅','🤳','💪','🦾','🦿','🦵','🦶','👂','🦻','👃','🧠','🫀','🫁','🦷','🦴','👀','👁️','👅','👄','💋',
  // Pessoas & Corpo
  '👶','👧','🧒','👦','👩','🧑','👨','👩‍🦱','🧑‍🦱','👨‍🦱','👩‍🦰','🧑‍🦰','👨‍🦰','👱‍♀️','👱','👱‍♂️','👩‍🦳','🧑‍🦳','👨‍🦳','👩‍🦲','🧑‍🦲','👨‍🦲','🧔','👵','🧓','👴','👲','👳‍♀️','👳','👳‍♂️','🧕','👮‍♀️','👮','👮‍♂️','👷‍♀️','👷','👷‍♂️','💂‍♀️','💂','💂‍♂️','🕵️‍♀️','🕵️','🕵️‍♂️','👩‍⚕️','🧑‍⚕️','👨‍⚕️','👩‍🌾','🧑‍🌾','👨‍🌾','👩‍🍳','🧑‍🍳','👨‍🍳','👩‍🎓','🧑‍🎓','👨‍🎓','👩‍🎤','🧑‍🎤','👨‍🎤','👩‍🏫','🧑‍🏫','👨‍🏫','👩‍🏭','🧑‍🏭','👨‍🏭','👩‍💻','🧑‍💻','👨‍💻','👩‍💼','🧑‍💼','👨‍💼','👩‍🔧','🧑‍🔧','👨‍🔧','👩‍🔬','🧑‍🔬','👨‍🔬','👩‍🎨','🧑‍🎨','👨‍🎨','👩‍🚒','🧑‍🚒','👨‍🚒','👩‍✈️','🧑‍✈️','👨‍✈️','👩‍🚀','🧑‍🚀','👨‍🚀','👩‍⚖️','🧑‍⚖️','👨‍⚖️','👰‍♀️','👰','👰‍♂️','🤵‍♀️','🤵','🤵‍♂️','👸','🤴','🥷','🦸‍♀️','🦸','🦸‍♂️','🦹‍♀️','🦹','🦹‍♂️','🧙‍♀️','🧙','🧙‍♂️','🧚‍♀️','🧚','🧚‍♂️','🧛‍♀️','🧛','🧛‍♂️','🧜‍♀️','🧜','🧜‍♂️','🧝‍♀️','🧝','🧝‍♂️','🧞‍♀️','🧞','🧞‍♂️','🧟‍♀️','🧟','🧟‍♂️',
  // Animais & Natureza
  '🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐻‍❄️','🐨','🐯','🦁','🐮','🐷','🐽','🐸','🐵','🙈','🙉','🙊','🐒','🐔','🐧','🐦','🐤','🐣','🐥','🦆','🦅','🦉','🦇','🐺','🐗','🐴','🦄','🐝','🪱','🐛','🦋','🐌','🐞','🐜','🪰','🪲','🪳','🦟','🦗','🕷️','🕸️','🦂','🐢','🐍','🦎','🦖','🦕','🐙','🦑','🦐','🦞','🦀','🐡','🐠','🐟','🐬','🐳','🐋','🦈','🐊','🐅','🐆','🦓','🦍','🦧','🦣','🐘','🦛','🦏','🐪','🐫','🦒','🦘','🦬','🐃','🐂','🐄','🐎','🐖','🐏','🐑','🦙','🐐','🦌','🐕','🐩','🦮','🐕‍🦺','🐈','🐈‍⬛','🪶','🐓','🦃','🦤','🦚','🦜','🦢','🦩','🕊️','🐇','🦝','🦨','🦡','🦫','🦦','🦥','🐁','🐀','🐿️','🦔',
  // Comida & Bebida
  '🍇','🍈','🍉','🍊','🍋','🍌','🍍','🥭','🍎','🍏','🍐','🍑','🍒','🍓','🫐','🥝','🍅','🫒','🥥','🥑','🍆','🥔','🥕','🌽','🌶️','🫑','🥒','🥬','🥦','🧄','🧅','🍄','🥜','🌰','🍞','🥐','🥖','🫓','🥨','🥯','🥞','🧇','🧀','🍖','🍗','🥩','🥓','🍔','🍟','🍕','🌭','🥪','🌮','🌯','🫔','🥙','🧆','🥚','🍳','🥘','🍲','🫕','🥣','🥗','🍿','🧈','🧂','🥫','🍱','🍘','🍙','🍚','🍛','🍜','🍝','🍠','🍢','🍣','🍤','🍥','🥮','🍡','🥟','🥠','🥡','🦀','🦞','🦐','🦑','🦪','🍦','🍧','🍨','🍩','🍪','🎂','🍰','🧁','🥧','🍫','🍬','🍭','🍮','🍯','🍼','🥛','☕','🫖','🍵','🍶','🍾','🍷','🍸','🍹','🍺','🍻','🥂','🥃','🥤','🧋','🧃','🧉','🧊',
  // Atividades & Esportes
  '⚽','🏀','🏈','⚾','🥎','🎾','🏐','🏉','🥏','🎱','🪀','🏓','🏸','🏒','🏑','🥍','🏏','🪃','🥅','⛳','🪁','🏹','🎣','🤿','🥊','🥋','🎽','🛹','🛼','🛷','⛸️','🥌','🎿','⛷️','🏂','🪂','🏋️‍♀️','🏋️','🏋️‍♂️','🤼‍♀️','🤼','🤼‍♂️','🤸‍♀️','🤸','🤸‍♂️','⛹️‍♀️','⛹️','⛹️‍♂️','🤺','🤾‍♀️','🤾','🤾‍♂️','🏌️‍♀️','🏌️','🏌️‍♂️','🏇','🧘‍♀️','🧘','🧘‍♂️','🏄‍♀️','🏄','🏄‍♂️','🏊‍♀️','🏊','🏊‍♂️','🤽‍♀️','🤽','🤽‍♂️','🚣‍♀️','🚣','🚣‍♂️','🧗‍♀️','🧗','🧗‍♂️','🚵‍♀️','🚵','🚵‍♂️','🚴‍♀️','🚴','🚴‍♂️','🏆','🥇','🥈','🥉','🏅','🎖️','🏵️','🎗️','🎫','🎟️','🎪','🤹‍♀️','🤹','🤹‍♂️','🎭','🩰','🎨','🎬','🎤','🎧','🎼','🎹','🎸','🎺','🪗','🎻','🎲','♟️','🎯','🎳','🎮','🎰','🧩',
  // Viagem & Lugares
  '🚗','🚕','🚙','🚌','🚎','🏎️','🚓','🚑','🚒','🚐','🛻','🚚','🚛','🚜','🦯','🦽','🦼','🛴','🚲','🛵','🏍️','🛺','🚨','🚔','🚍','🚘','🚖','🚡','🚠','🚟','🚃','🚋','🚞','🚝','🚄','🚅','🚈','🚂','🚆','🚇','🚊','🚉','✈️','🛫','🛬','🛩️','💺','🛰️','🚀','🛸','🚁','🛶','⛵','🚤','🛥️','🛳️','⛴️','🚢','⚓','🪝','⛽','🚧','🚦','🚥','🚏','🗺️','🗿','🗽','🗼','🏰','🏯','🏟️','🎡','🎢','🎠','⛲','⛱️','🏖️','🏝️','🏜️','🌋','⛰️','🏔️','🗻','🏕️','⛺','🏠','🏡','🏘️','🏚️','🏗️','🏭','🏢','🏬','🏣','🏤','🏥','🏦','🏨','🏪','🏫','🏩','💒','🏛️','⛪','🕌','🕍','🛕','🕋','⛩️','🛤️','🛣️','🗾','🎑','🏞️','🌅','🌄','🌠','🎇','🎆','🌇','🌆','🏙️','🌃','🌌','🌉','🌁',
  // Objetos
  '⌚','📱','📲','💻','⌨️','🖥️','🖨️','🖱️','🖲️','🕹️','🗜️','💽','💾','💿','📀','📼','📷','📸','📹','🎥','📽️','🎞️','📞','☎️','📟','📠','📺','📻','🎙️','🎚️','🎛️','🧭','⏱️','⏲️','⏰','🕰️','⌛','⏳','📡','🔋','🔌','💡','🔦','🕯️','🪔','🧯','🛢️','💸','💵','💴','💶','💷','🪙','💰','💳','💎','⚖️','🪜','🧰','🪛','🔧','🔨','⚒️','🛠️','⛏️','🪚','🔩','⚙️','🪤','🧱','⛓️','🧲','🔫','💣','🧨','🪓','🔪','🗡️','⚔️','🛡️','🚬','⚰️','🪦','⚱️','🏺','🔮','📿','🧿','💈','⚗️','🔭','🔬','🕳️','🩹','🩺','💊','💉','🩸','🧬','🦠','🧫','🧪','🌡️','🧹','🪠','🧺','🧻','🚽','🚰','🚿','🛁','🛀','🧼','🪥','🪒','🧽','🪣','🧴','🛎️','🔑','🗝️','🚪','🪑','🛋️','🛏️','🛌','🧸','🪆','🖼️','🪞','🪟','🛍️','🛒','🎁','🎈','🎏','🎀','🪄','🪅','🎊','🎉','🎎','🏮','🎐','🧧','✉️','📩','📨','📧','💌','📥','📤','📦','🏷️','🪧','📪','📫','📬','📭','📮','📯','📜','📃','📄','📑','🧾','📊','📈','📉','🗒️','🗓️','📆','📅','🗑️','📇','🗃️','🗳️','🗄️','📋','📁','📂','🗂️','🗞️','📰','📓','📔','📒','📕','📗','📘','📙','📚','📖','🔖','🧷','🔗','📎','🖇️','📐','📏','🧮','📌','📍','✂️','🖊️','🖋️','✒️','🖌️','🖍️','📝','✏️','🔍','🔎','🔏','🔐','🔒','🔓',
  // Símbolos
  '❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','☮️','✝️','☪️','🕉️','☸️','✡️','🔯','🕎','☯️','☦️','🛐','⛎','♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓','🆔','⚛️','🉑','☢️','☣️','📴','📳','🈶','🈚','🈸','🈺','🈷️','✴️','🆚','💮','🉐','㊙️','㊗️','🈴','🈵','🈹','🈲','🅰️','🅱️','🆎','🆑','🅾️','🆘','❌','⭕','🛑','⛔','📛','🚫','💯','💢','♨️','🚷','🚯','🚳','🚱','🔞','📵','🚭','❗','❕','❓','❔','‼️','⁉️','🔅','🔆','〽️','⚠️','🚸','🔱','⚜️','🔰','♻️','✅','🈯','💹','❇️','✳️','❎','🌐','💠','Ⓜ️','🌀','💤','🏧','🚾','♿','🅿️','🛗','🈳','🈂️','🛂','🛃','🛄','🛅','🚹','🚺','🚼','⚧️','🚻','🚮','🎦','📶','🈁','🔣','ℹ️','🔤','🔡','🔠','🆖','🆗','🆙','🆒','🆕','🆓','0️⃣','1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟','🔢','#️⃣','*️⃣','⏏️','▶️','⏸️','⏯️','⏹️','⏺️','⏭️','⏮️','⏩','⏪','⏫','⏬','◀️','🔼','🔽','➡️','⬅️','⬆️','⬇️','↗️','↘️','↙️','↖️','↕️','↔️','↪️','↩️','⤴️','⤵️','🔀','🔁','🔂','🔄','🔃','🎵','🎶','➕','➖','➗','✖️','♾️','💲','💱','™️','©️','®️','〰️','➰','➿','🔚','🔙','🔛','🔝','🔜','✔️','☑️','🔘','🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤','🔺','🔻','🔸','🔹','🔶','🔷','🔳','🔲','▪️','▫️','◾','◽','◼️','◻️','🟥','🟧','🟨','🟩','🟦','🟪','⬛','⬜','🟫','🔈','🔇','🔉','🔊','🔔','🔕','📣','📢','👁️‍🗨️','💬','💭','🗯️','♠️','♣️','♥️','♦️','🃏','🎴','🀄','🕐','🕑','🕒','🕓','🕔','🕕','🕖','🕗','🕘','🕙','🕚','🕛','🕜','🕝','🕞','🕟','🕠','🕡','🕢','🕣','🕤','🕥','🕦','🕧',
  // Bandeiras
  '🏴','🏳️','🏳️‍🌈','🏳️‍⚧️','🏴‍☠️','🇦🇨','🇦🇩','🇦🇪','🇦🇫','🇦🇬','🇦🇮','🇦🇱','🇦🇲','🇦🇴','🇦🇶','🇦🇷','🇦🇸','🇦🇹','🇦🇺','🇦🇼','🇦🇽','🇦🇿','🇧🇦','🇧🇧','🇧🇩','🇧🇪','🇧🇫','🇧🇬','🇧🇭','🇧🇮','🇧🇯','🇧🇱','🇧🇲','🇧🇳','🇧🇴','🇧🇶','🇧🇷','🇧🇸','🇧🇹','🇧🇻','🇧🇼','🇧🇾','🇧🇿','🇨🇦','🇨🇨','🇨🇩','🇨🇫','🇨🇬','🇨🇭','🇨🇮','🇨🇰','🇨🇱','🇨🇲','🇨🇳','🇨🇴','🇨🇵','🇨🇷','🇨🇺','🇨🇻','🇨🇼','🇨🇽','🇨🇾','🇨🇿','🇩🇪','🇩🇬','🇩🇯','🇩🇰','🇩🇲','🇩🇴','🇩🇿','🇪🇦','🇪🇨','🇪🇪','🇪🇬','🇪🇭','🇪🇷','🇪🇸','🇪🇹','🇪🇺','🇫🇮','🇫🇯','🇫🇰','🇫🇲','🇫🇴','🇫🇷','🇬🇦','🇬🇧','🇬🇩','🇬🇪','🇬🇫','🇬🇬','🇬🇭','🇬🇮','🇬🇱','🇬🇲','🇬🇳','🇬🇵','🇬🇶','🇬🇷','🇬🇸','🇬🇹','🇬🇺','🇬🇼','🇬🇾','🇭🇰','🇭🇲','🇭🇳','🇭🇷','🇭🇹','🇭🇺','🇮🇨','🇮🇩','🇮🇪','🇮🇱','🇮🇲','🇮🇳','🇮🇴','🇮🇶','🇮🇷','🇮🇸','🇮🇹','🇯🇪','🇯🇲','🇯🇴','🇯🇵','🇰🇪','🇰🇬','🇰🇭','🇰🇮','🇰🇲','🇰🇳','🇰🇵','🇰🇷','🇰🇼','🇰🇾','🇰🇿','🇱🇦','🇱🇧','🇱🇨','🇱🇮','🇱🇰','🇱🇷','🇱🇸','🇱🇹','🇱🇺','🇱🇻','🇱🇾','🇲🇦','🇲🇨','🇲🇩','🇲🇪','🇲🇫','🇲🇬','🇲🇭','🇲🇰','🇲🇱','🇲🇲','🇲🇳','🇲🇴','🇲🇵','🇲🇶','🇲🇷','🇲🇸','🇲🇹','🇲🇺','🇲🇻','🇲🇼','🇲🇽','🇲🇾','🇲🇿','🇳🇦','🇳🇨','🇳🇪','🇳🇫','🇳🇬','🇳🇮','🇳🇱','🇳🇴','🇳🇵','🇳🇷','🇳🇺','🇳🇿','🇴🇲','🇵🇦','🇵🇪','🇵🇫','🇵🇬','🇵🇭','🇵🇰','🇵🇱','🇵🇲','🇵🇳','🇵🇷','🇵🇸','🇵🇹','🇵🇼','🇵🇾','🇶🇦','🇷🇪','🇷🇴','🇷🇸','🇷🇺','🇷🇼','🇸🇦','🇸🇧','🇸🇨','🇸🇩','🇸🇪','🇸🇬','🇸🇭','🇸🇮','🇸🇯','🇸🇰','🇸🇱','🇸🇲','🇸🇳','🇸🇴','🇸🇷','🇸🇸','🇸🇹','🇸🇻','🇸🇽','🇸🇾','🇸🇿','🇹🇦','🇹🇨','🇹🇩','🇹🇫','🇹🇬','🇹🇭','🇹🇯','🇹🇰','🇹🇱','🇹🇲','🇹🇳','🇹🇴','🇹🇷','🇹🇹','🇹🇻','🇹🇼','🇹🇿','🇺🇦','🇺🇬','🇺🇲','🇺🇳','🇺🇸','🇺🇾','🇺🇿','🇻🇦','🇻🇨','🇻🇪','🇻🇬','🇻🇮','🇻🇳','🇻🇺','🇼🇫','🇼🇸','🇽🇰','🇾🇪','🇾🇹','🇿🇦','🇿🇲','🇿🇼','🏴','🏴','🏴'
];
const EMOJI_OPTIONS_HTML = EMOJI_OPTIONS.map(e => `<option value="${e}">${e}</option>`).join('');

if (manageBtn) {
  manageBtn.addEventListener('click', () => {
    manageCategoriesModal.style.display = 'flex';
    renderManageCategoriesModal();
  });
}

// Fechar modal ao clicar na sobreposição
if (manageCategoriesModal) {
  manageCategoriesModal.addEventListener('click', (e) => {
    if (e.target === manageCategoriesModal) {
      manageCategoriesModal.style.display = 'none';
    }
  });

  // Botão fechar
  const closeBtn = manageCategoriesModal.querySelector('.modal-close');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      manageCategoriesModal.style.display = 'none';
    });
  }
}

async function renderManageCategoriesModal(selectedCategoryId = null) {
  if (!manageCategoriesContent) return;
  
  manageCategoriesContent.innerHTML = '<div style="text-align:center;padding:40px;color:#64748b;">⏳ Carregando categorias...</div>';

  try {
    const catsResp = await window.persistencia.listarCategorias();
    const prodsResp = await window.persistencia.listarProdutos();
    
    if (!catsResp.ok) {
      manageCategoriesContent.innerHTML = '<div style="color:#ef4444;text-align:center;padding:40px;">❌ Erro ao carregar categorias.</div>';
      return;
    }
    
    const categorias = catsResp.categorias || [];
    const produtos = prodsResp.ok ? prodsResp.produtos || [] : [];

    const emojiOptionsHtml = EMOJI_OPTIONS_HTML;
    
    if (categorias.length === 0) {
      manageCategoriesContent.innerHTML = `
        <div style="text-align:center;padding:40px;color:#64748b;">
          <div style="font-size:48px;margin-bottom:16px;">📋</div>
          <p style="margin:0 0 16px 0;font-size:16px;">Nenhuma categoria cadastrada</p>
          <button onclick="window.addCategoria()" style="
            background: linear-gradient(135deg, #10b981 0%, #059669 100%);
            color: white;
            border: none;
            padding: 12px 24px;
            border-radius: 8px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
          ">➕ Adicionar Primeira Categoria</button>
        </div>
      `;
      return;
    }
    
    // Layout: 2 colunas se tela largura > 1200px, senão 1 coluna
    const isTall = window.innerHeight > window.innerWidth;
    const gridCols = isTall ? '1fr' : '1.5fr 1fr';
    
    let html = `<div style="display: grid; grid-template-columns: ${gridCols}; gap: 32px; height: 100%;">`;
    
    // COLUNA 1: CATEGORIAS EM COLUNAS MÚLTIPLAS
    html += '<div class="manage-section">';
    html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">';
    html += '<h4 style="margin:0;font-size:18px;color:#1e293b;font-weight:700;">📂 Categorias</h4>';
    html += '<button onclick="window.addCategoria()" style="background:#10b981;color:white;border:none;padding:6px 12px;border-radius:6px;cursor:pointer;font-size:12px;font-weight:600;">➕ Nova</button>';
    html += '</div>';
    
    // Grid de categorias em 2 colunas
    html += '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; max-height: 70vh; overflow-y: auto; padding-right: 8px;">';
    
    const initialId = selectedCategoryId || activeCategoryId || (categorias[0] && categorias[0].id_categoria);
    activeCategoryId = initialId || null;

    categorias.forEach(cat => {
      const catProds = produtos.filter(p => p.id_categoria === cat.id_categoria);
      const isActive = activeCategoryId === cat.id_categoria;
      const isImage = cat.icone && cat.icone.match(/\.(png|jpg|jpeg|svg)$/i);
      const iconDisplay = isImage ? `<img src="assets/${encodeURI(cat.icone)}" style="width:32px;height:32px;border-radius:6px;border:1px solid #e2e8f0;">` : `<span style="font-size:24px;">${cat.icone || '📁'}</span>`;
      const safeId = cat.id_categoria.replace(/'/g, "\\'");
      html += `
        <div class="categoria-card" data-cat-id="${safeId}" style="cursor: pointer; transition: all 0.2s; ${isActive ? 'border-color:#6366f1;background:#f0f4ff;' : ''}" onclick="window.editarCategoriaDetail('${safeId}')">
          <div style="margin-bottom:8px;">${iconDisplay}</div>
          <div style="font-weight:700;color:#1e293b;font-size:14px;margin-bottom:4px;">${cat.nome}</div>
          <div style="font-size:12px;color:#64748b;margin-bottom:8px;">📦 ${catProds.length} produto(s)</div>
          <button onclick="event.stopPropagation();window.removeCategoria('${safeId}')" 
            style="background:#fee2e2;color:#dc2626;border:none;padding:4px 8px;border-radius:4px;cursor:pointer;font-size:11px;font-weight:600;width:100%;">
            🗑️ Remover
          </button>
        </div>
      `;
    });
    
    html += '</div>';
    html += '</div>';
    
    // COLUNA 2: DETALHES E PRODUTOS
    html += '<div class="manage-section" style="border-left:1px solid #e2e8f0;padding-left:32px;">';
    html += '<h4 style="margin:0;font-size:18px;color:#1e293b;font-weight:700;margin-bottom:16px;">➕ Nova Categoria</h4>';
    html += `
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:16px;">
        <form id="novaCategoriaForm" onsubmit="window.criarCategoria(this, event); return false;">
          <div style="display:grid;gap:12px;">
            <div><label style="font-size:12px;color:#64748b;font-weight:600;">Nome:</label><input type="text" name="nome" id="novaCategoriaNome" placeholder="Ex: Bebidas" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;" required></div>
            <div>
              <label style="font-size:12px;color:#64748b;font-weight:600;">Imagem:</label>
              <div style="display:flex;gap:8px;align-items:center;">
                <img src="assets/doacoes.png" style="width:32px;height:32px;border-radius:6px;border:1px solid #e2e8f0;" id="icon-preview-new-category">
                <input type="file" name="icone" accept="image/*" onchange="window.previewCategoryIcon('new-category', this)" style="flex:1;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
              </div>
              <small style="font-size:11px;color:#64748b;margin-top:4px;display:block;">💡 Escolha uma imagem para representar a categoria</small>
            </div>
            <div><label style="font-size:12px;color:#64748b;font-weight:600;">Descrição:</label><input type="text" name="descricao" placeholder="Ex: Produtos para doação" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;"></div>
            <button type="submit" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%);color:white;border:none;padding:10px;border-radius:6px;cursor:pointer;font-weight:600;font-size:13px;">➕ Criar Categoria</button>
          </div>
        </form>
      </div>
    `;
    html += '<h4 style="margin:0;font-size:18px;color:#1e293b;font-weight:700;margin-bottom:16px;">📦 Produtos</h4>';
    html += '<div id="categoriasDetail" style="max-height:60vh;overflow-y:auto;padding-right:8px;"></div>';
    html += '</div>';
    
    html += '</div>';
    manageCategoriesContent.innerHTML = html;
    
    // Mostrar primeira categoria por padrão
    if (initialId) {
      window.editarCategoriaDetail(initialId);
    }
    
  } catch (err) {
    manageCategoriesContent.innerHTML = '<div style="color:#ef4444;text-align:center;padding:40px;">❌ Erro: ' + (err.message || err) + '</div>';
    console.error(err);
  }
}

window.editarCategoriaDetail = function(id_categoria) {
  const detailDiv = document.getElementById('categoriasDetail');
  if (!detailDiv) return;
  
  activeCategoryId = id_categoria;
  
  // Atualizar aparência visual
  document.querySelectorAll('.categoria-card').forEach(card => {
    card.style.borderColor = '#e2e8f0';
    card.style.background = '#f8fafc';
  });
  const activeCard = document.querySelector(`.categoria-card[data-cat-id="${id_categoria}"]`);
  if (activeCard) {
    activeCard.style.borderColor = '#6366f1';
    activeCard.style.background = '#f0f4ff';
  }
  
  // Mostrar loading
  detailDiv.innerHTML = '<div style="text-align:center;padding:20px;color:#64748b;">⏳ Carregando detalhes...</div>';
  
  window.persistencia.listarCategorias().then(async catsResp => {
    try {
      const prodsResp = await window.persistencia.listarProdutos();
      const categorias = catsResp.categorias || [];
      const produtos = prodsResp.ok ? prodsResp.produtos || [] : [];
      
      const cat = categorias.find(c => c.id_categoria === id_categoria);
      if (!cat) {
        detailDiv.innerHTML = '<div style="color:#ef4444;text-align:center;padding:20px;">❌ Categoria não encontrada</div>';
        return;
      }
      
      const catProds = produtos.filter(p => p.id_categoria === id_categoria);
    
    let html = '';
    
    const safeId = cat.id_categoria.replace(/'/g, "\\'");
    
    // Formulário para editar categoria
    html += `<div style="background:#f0f4ff;border:2px solid #6366f1;border-radius:12px;padding:16px;margin-bottom:16px;">`;
    html += `<h5 style="margin:0 0 12px 0;color:#1e293b;font-size:14px;font-weight:700;">✏️ Editar Categoria</h5>`;
    html += `<form onsubmit="window.salvarCategoria('${safeId}', this, event); return false;">`;
    html += `<div style="display:grid;gap:12px;">`;
    html += `<div><label style="font-size:12px;color:#64748b;font-weight:600;">Nome:</label><input type="text" name="nome" id="editCategoriaNome_${safeId}" value="${cat.nome || ''}" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;" required></div>`;
    html += `<div>
      <label style="font-size:12px;color:#64748b;font-weight:600;">Imagem:</label>
      <div style="display:flex;gap:8px;align-items:center;">`;
    const isImage = cat.icone && cat.icone.match(/\.(png|jpg|jpeg|svg)$/i);
    if (isImage) {
      html += `<img src="assets/${encodeURI(cat.icone)}" style="width:32px;height:32px;border-radius:6px;border:1px solid #e2e8f0;" id="icon-preview-edit-${safeId}">`;
    } else {
      html += `<span style="width:32px;height:32px;border-radius:6px;border:1px solid #e2e8f0;display:flex;align-items:center;justify-content:center;font-size:24px;" id="icon-preview-edit-${safeId}">${cat.icone || '📁'}</span>`;
    }
    html += `<input type="file" name="icone" accept="image/*" onchange="window.previewCategoryIcon('edit-${safeId}', this)" style="flex:1;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;">
      </div>
      <small style="font-size:11px;color:#64748b;margin-top:4px;display:block;">💡 Escolha uma imagem para representar a categoria</small>
    </div>`;
    html += `<div><label style="font-size:12px;color:#64748b;font-weight:600;">Descrição:</label><input type="text" name="descricao" value="${cat.descricao || ''}" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;"></div>`;
    html += `<button type="submit" style="background:linear-gradient(135deg, #10b981 0%, #059669 100%);color:white;border:none;padding:10px;border-radius:6px;cursor:pointer;font-weight:600;font-size:13px;">💾 Salvar Categoria</button>`;
    html += `</form></div>`;
    
    // Produtos da categoria
    html += `<h5 style="margin:16px 0 12px 0;color:#1e293b;font-size:14px;font-weight:700;">📦 Produtos (${catProds.length})</h5>`;
    
    if (catProds.length === 0) {
      html += `<div style="background:#f8fafc;padding:12px;border-radius:6px;color:#64748b;font-size:13px;text-align:center;">Nenhum produto nesta categoria</div>`;
    } else {
      html += `<div style="display:flex;flex-direction:column;gap:8px;max-height:400px;overflow-y:auto;">`;
      catProds.forEach(prod => {
        const currentIcon = prod.icone || '';
        const isImage = currentIcon.match(/\.(png|jpg|jpeg|svg)$/i);
        const iconDisplay = isImage ? `<img src="assets/${encodeURI(currentIcon)}" style="width:24px;height:24px;border-radius:4px;" id="icon-preview-${prod.id_produto}">` : `<span style="font-size:24px;">${currentIcon || '📦'}</span>`;
        html += `<form onsubmit="return window.salvarProduto('${prod.id_produto}', this)" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;display:grid;grid-template-columns:1fr 100px 100px auto;gap:8px;align-items:end;">`;
        html += `<input type="hidden" name="id_categoria" value="${id_categoria}">`;
        html += `<div><div style="font-size:11px;color:#64748b;margin-bottom:4px;">Nome</div><input name="nome" type="text" value="${prod.nome || ''}" style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;" required></div>`;
        html += `<div><div style="font-size:11px;color:#64748b;margin-bottom:4px;">Valor</div><input name="valor_fixo" type="number" step="0.01" value="${Number(prod.valor_fixo || 0).toFixed(2)}" style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;"></div>`;
        html += `<div><div style="font-size:11px;color:#64748b;margin-bottom:4px;">Ícone</div><div style="display:flex;gap:4px;align-items:center;">${iconDisplay}<input name="icone" type="file" accept="image/*" onchange="window.previewProductIcon('${prod.id_produto}', this)" style="font-size:10px;"></div></div>`;
        html += `<div style="display:flex;gap:6px;">
          <button type="submit" style="background:#10b981;color:white;border:none;padding:6px 10px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:600;">✓</button>
          <button type="button" onclick="window.removeProduto('${prod.id_produto}')" style="background:#fee2e2;color:#dc2626;border:none;padding:6px 10px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:600;">🗑️</button>
        </div>`;
        html += `</form>`;
      });
      html += `</div>`;
    }
    
    // Adicionar novo produto - formulário inline
    html += `<div id="novoProdutoForm_${id_categoria}" style="margin-top:12px;background:#f0f9ff;border:2px solid #0ea5e9;border-radius:8px;padding:12px;display:none;">`;
    html += `<h6 style="margin:0 0 8px 0;color:#1e293b;font-size:13px;font-weight:700;">➕ Novo Produto</h6>`;
    html += `<form onsubmit="return window.criarProduto('${id_categoria}', this)">`;
    html += `<div style="display:grid;grid-template-columns:1fr 100px 100px auto;gap:8px;align-items:end;">`;
    html += `<input type="hidden" name="id_categoria" value="${id_categoria}">`;
    html += `<div><div style="font-size:11px;color:#64748b;margin-bottom:4px;">Nome</div><input name="nome" type="text" placeholder="Nome do produto" style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;" required></div>`;
    html += `<div><div style="font-size:11px;color:#64748b;margin-bottom:4px;">Valor</div><input name="valor_fixo" type="number" step="0.01" placeholder="0.00" style="width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;" required></div>`;
    html += `<div><div style="font-size:11px;color:#64748b;margin-bottom:4px;">Ícone</div><div style="display:flex;gap:4px;align-items:center;"><img src="assets/default-product.svg" style="width:24px;height:24px;border-radius:4px;" id="icon-preview-new-${id_categoria}"><input name="icone" type="file" accept="image/*" onchange="window.previewProductIcon('new-${id_categoria}', this)" style="font-size:10px;"></div></div>`;
    html += `<div style="display:flex;gap:6px;">
      <button type="submit" style="background:#10b981;color:white;border:none;padding:6px 10px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:600;">✓ Criar</button>
      <button type="button" onclick="document.getElementById('novoProdutoForm_${id_categoria}').style.display='none'" style="background:#6b7280;color:white;border:none;padding:6px 10px;border-radius:6px;cursor:pointer;font-size:11px;font-weight:600;">✕</button>
    </div>`;
    html += `</div></form></div>`;
    
    html += `<button onclick="document.getElementById('novoProdutoForm_${id_categoria}').style.display='block'; this.style.display='none';" style="margin-top:12px;background:#6366f1;color:white;border:none;padding:10px;border-radius:6px;cursor:pointer;font-weight:600;font-size:13px;width:100%;">➕ Adicionar Produto</button>`;
    
    detailDiv.innerHTML = html;
    } catch (err) {
      console.error('Erro ao carregar detalhes da categoria:', err);
      detailDiv.innerHTML = '<div style="color:#ef4444;text-align:center;padding:20px;">❌ Erro ao carregar detalhes: ' + (err.message || err) + '</div>';
    }
  }).catch(err => {
    console.error('Erro ao listar categorias:', err);
    detailDiv.innerHTML = '<div style="color:#ef4444;text-align:center;padding:20px;">❌ Erro ao carregar categorias: ' + (err.message || err) + '</div>';
  });
};

// Função para atualizar sugestões de emoji com base no nome digitado
window.atualizarSugestoesEmoji = function(nome, selectId) {
  const select = document.getElementById(selectId);
  if (!select) return;
  
  const emojisFiltrados = sugerirEmojis(nome);
  const optionsHTML = emojisFiltrados.map(e => `<option value="${e}">${e}</option>`).join('');
  select.innerHTML = `<option value="">📁 Escolher emoji</option>${optionsHTML}`;
  
  // Sugerir automaticamente o primeiro emoji no campo de input se estiver vazio
  const inputField = select.previousElementSibling;
  if (inputField && !inputField.value && emojisFiltrados.length > 0) {
    inputField.value = emojisFiltrados[0];
  }
};

window.addCategoria = async function() {
  const form = document.getElementById('novaCategoriaForm');
  if (form && form.nome) {
    form.nome.focus();
    return;
  }
  const nome = await showInputModal('📝 Nome da nova categoria:', 'Digite o nome da categoria');
  if (!nome || nome.trim() === '') return;
  const id_categoria = 'cat_' + Date.now();
  window.persistencia.inserirCategoria({
    id_categoria,
    nome: nome.trim(),
    descricao: '',
    icone: '📁'
  })
    .then(() => {
      setTimeout(() => {
        activeCategoryId = id_categoria;
        renderManageCategoriesModal(id_categoria);
        carregarProdutos();
      }, 100);
    })
    .catch(err => alert('❌ Erro: ' + err));
};

window.criarCategoria = async function(form, event) {
  if (event) event.preventDefault();
  
  const nome = (form.nome.value || '').trim();
  const descricao = (form.descricao.value || '').trim();
  const iconeFile = form.icone.files[0];
  
  if (!nome) { 
    alert('⚠️ Nome é obrigatório'); 
    return false; 
  }

  // Gerar ID antes de usar em upload
  const id_categoria = 'cat_' + Date.now();
  
  let icone = 'doacoes.png'; // default
  if (iconeFile) {
    try {
      const ext = iconeFile.name.split('.').pop().toLowerCase();
      const fileName = `cat_${id_categoria}.${ext}`;
      const arrayBuffer = await iconeFile.arrayBuffer();
      const fileData = new Uint8Array(arrayBuffer);
      
      const uploadResult = await window.upload.categoryImage(fileName, Array.from(fileData));
      if (uploadResult.ok) {
        icone = uploadResult.fileName;
      } else {
        alert('❌ Erro ao fazer upload da imagem: ' + uploadResult.error);
        return false;
      }
    } catch (err) {
      alert('❌ Erro ao processar imagem: ' + err);
      return false;
    }
  }
  
  try {
    console.log('🔵 [1/6] Inserindo categoria no banco...', { id_categoria, nome, descricao, icone });
    
    // Inserir categoria no banco
    const resultado = await window.persistencia.inserirCategoria({
      id_categoria,
      nome,
      descricao,
      icone
    });
    
    if (!resultado || !resultado.ok) {
      throw new Error('Falha ao inserir categoria: ' + (resultado?.error || 'Resposta inválida'));
    }
    
    console.log('✅ [2/6] Categoria inserida no banco');
    
    // Aguardar 500ms para garantir persistência completa
    console.log('⏳ [3/6] Aguardando persistência (500ms)...');
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Verificar se foi realmente salva
    const verificacao = await window.persistencia.listarCategorias();
    const categoriaEncontrada = verificacao.categorias?.find(c => c.id_categoria === id_categoria);
    
    if (!categoriaEncontrada) {
      throw new Error('Categoria não foi encontrada no banco após inserção!');
    }
    
    console.log('✅ [4/6] Categoria verificada no banco:', categoriaEncontrada);
    
    // Limpar formulário
    form.reset();
    
    // Definir categoria ativa
    activeCategoryId = id_categoria;
    
    // Recarregar produtos para atualizar o menu
    console.log('🔄 [5/6] Recarregando menu de produtos...');
    await carregarProdutos();
    console.log('✅ [5/6] Menu atualizado');
    
    // Aguardar renderização do menu
    await new Promise(resolve => setTimeout(resolve, 200));
    
    // Verificar se apareceu no menu
    const categoriesDiv = document.getElementById('categories');
    const categoryCards = categoriesDiv?.querySelectorAll('.product-card') || [];
    const categoriasNoMenu = Array.from(categoryCards).map(card => card.querySelector('.name')?.textContent || '');
    const apareceNoMenu = categoriasNoMenu.includes(nome);
    
    console.log('📊 [6/6] Categorias no menu:', categoriasNoMenu);
    console.log(apareceNoMenu ? '✅ [6/6] Categoria aparece no menu!' : '❌ [6/6] Categoria NÃO aparece no menu!');
    
    // Atualizar modal para mostrar a nova categoria
    renderManageCategoriesModal(id_categoria);
    
    if (apareceNoMenu) {
      console.log('🎉 Categoria "' + nome + '" criada com sucesso!');
    }
  } catch (err) {
    console.error('❌ Erro ao criar categoria:', err);
    alert('❌ Erro ao criar categoria: ' + err.message);
  }
  
  return false;
};

window.salvarCategoria = async function(id_categoria, form, event) {
  if (event) event.preventDefault();
  
  const nome = form.nome.value.trim();
  const descricao = form.descricao.value.trim();
  const iconeInput = form.querySelector('input[name="icone"]') || form.icone;
  const iconeFile = iconeInput?.files?.[0];
  
  console.log('🔍 [DEBUG] Salvando categoria:', id_categoria);
  console.log('  - Nome:', nome);
  console.log('  - Input de ícone encontrado:', !!iconeInput);
  console.log('  - Arquivo selecionado:', iconeFile?.name || 'NENHUM');
  console.log('  - Tamanho do arquivo:', iconeFile?.size || 0, 'bytes');
  
  if (!nome) { 
    alert('⚠️ Nome é obrigatório'); 
    return false; 
  }
  
  // Get current category to preserve existing icone if no new file
  const catsResp = await window.persistencia.listarCategorias();
  const currentCat = catsResp.categorias?.find(c => c.id_categoria === id_categoria);
  let icone = currentCat?.icone || 'doacoes.png';
  
  console.log('  - Ícone atual no banco:', icone);
  
  if (iconeFile && iconeFile.size > 0) {
    console.log('  ✅ Arquivo detectado, iniciando upload...');
    try {
      const ext = iconeFile.name.split('.').pop().toLowerCase();
      const fileName = `cat_${id_categoria}.${ext}`;
      const arrayBuffer = await iconeFile.arrayBuffer();
      const fileData = new Uint8Array(arrayBuffer);
      
      const uploadResult = await window.upload.categoryImage(fileName, Array.from(fileData));
      if (uploadResult.ok) {
        icone = uploadResult.fileName;
        console.log('✅ Nova imagem salva para categoria:', icone);
        // Delete old file if different and is an image
        if (currentCat?.icone && currentCat.icone !== icone && currentCat.icone.match(/\.(png|jpg|jpeg|svg)$/i)) {
          try {
            await window.fs.deleteFile(`renderer/assets/${currentCat.icone}`);
            console.log('🗑️ Imagem antiga deletada:', currentCat.icone);
          } catch (e) {
            console.warn('Não foi possível deletar imagem antiga:', e);
          }
        }
      } else {
        alert('❌ Erro ao fazer upload da imagem: ' + uploadResult.error);
        return false;
      }
    } catch (err) {
      alert('❌ Erro ao processar imagem: ' + err);
      return false;
    }
  } else {
    console.log('📝 Mantendo ícone atual da categoria:', icone);
  }
  
  try {
    console.log('🔵 [1/5] Editando categoria no banco...');
    console.log('  - ID:', id_categoria);
    console.log('  - Nome:', nome);
    console.log('  - Descrição:', descricao);
    console.log('  - Ícone (ANTES de salvar):', icone);
    console.log('  - Tipo do ícone:', icone && icone.match(/\.(png|jpg|jpeg|svg)$/i) ? 'IMAGEM' : 'EMOJI/TEXTO');
    
    // Editar categoria no banco
    const resultado = await window.persistencia.editarCategoria({
      id_categoria,
      nome,
      descricao,
      icone
    });
    
    if (!resultado || !resultado.ok) {
      throw new Error('Falha ao editar categoria: ' + (resultado?.error || 'Resposta inválida'));
    }
    
    console.log('✅ [2/5] Categoria editada no banco');
    
    // Aguardar 500ms para garantir persistência completa
    console.log('⏳ [3/5] Aguardando persistência (500ms)...');
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Verificar se foi realmente salva
    const verificacao = await window.persistencia.listarCategorias();
    const categoriaAtualizada = verificacao.categorias?.find(c => c.id_categoria === id_categoria);
    
    if (categoriaAtualizada) {
      console.log('📊 [3.5/5] Categoria verificada no banco:', categoriaAtualizada);
      console.log('  - Ícone salvo no banco:', categoriaAtualizada.icone);
      console.log('  - Tipo:', categoriaAtualizada.icone && categoriaAtualizada.icone.match(/\.(png|jpg|jpeg|svg)$/i) ? 'IMAGEM' : 'EMOJI/TEXTO');
    } else {
      console.error('❌ Categoria não encontrada após salvar!');
    }
    
    // Definir categoria ativa
    activeCategoryId = id_categoria;
    
    // Recarregar produtos para atualizar o menu
    console.log('🔄 [4/5] Recarregando menu de produtos...');
    await carregarProdutos();
    console.log('✅ [4/5] Menu atualizado');
    
    // Aguardar renderização
    await new Promise(resolve => setTimeout(resolve, 200));
    
    // Verificar se apareceu no menu
    const categoriesDiv = document.getElementById('categories');
    const categoryCards = categoriesDiv?.querySelectorAll('.product-card') || [];
    const categoriasNoMenu = Array.from(categoryCards).map(card => card.querySelector('.name')?.textContent || '');
    const apareceNoMenu = categoriasNoMenu.includes(nome);
    
    console.log('📊 [5/5] Categorias no menu:', categoriasNoMenu);
    console.log(apareceNoMenu ? '✅ [5/5] Categoria aparece no menu!' : '❌ [5/5] Categoria NÃO aparece no menu!');
    
    // Atualizar modal para mostrar a categoria editada
    renderManageCategoriesModal(id_categoria);
    
    if (apareceNoMenu) {
      console.log('🎉 Categoria "' + nome + '" salva com sucesso!');
      // Fechar modal de gerenciamento após salvar
      // document.getElementById('manageCategoriesModal').style.display = 'none';
    }
  } catch (err) {
    console.error('❌ Erro ao salvar categoria:', err);
    alert('❌ Erro ao salvar categoria: ' + err.message);
  }
  
  return false;
};

window.removeCategoria = function(id_categoria) {
  if (!confirm('🗑️ Remover esta categoria? Todos os produtos serão removidos!')) return;
  
  window.persistencia.removerCategoria(id_categoria)
    .then(() => {
      setTimeout(() => {
        renderManageCategoriesModal();
        carregarProdutos();
      }, 100);
    })
    .catch(err => alert('❌ Erro: ' + err));
};

window.addProduto = async function(id_categoria) {
  const nome = await showInputModal('📝 Nome do novo produto:', 'Digite o nome do produto');
  if (!nome || nome.trim() === '') return;
  
  const valor = await showInputModal('💰 Valor (ex: 10.50):', 'Digite o valor');
  const valor_fixo = parseFloat(valor || '0');
  
  if (isNaN(valor_fixo) || valor_fixo < 0) { alert('⚠️ Valor inválido'); return; }
  
  const id_produto = 'prod_' + Date.now();
  
  window.persistencia.inserirProduto({
    id_produto,
    id_categoria,
    nome: nome.trim(),
    valor_fixo,
    icone: ''
  })
    .then(() => {
      setTimeout(() => {
        activeCategoryId = id_categoria;
        renderManageCategoriesModal(id_categoria);
        carregarProdutos();
      }, 100);
    })
    .catch(err => alert('❌ Erro: ' + err));
};

window.criarProduto = async function(id_categoria, form) {
  const nome = (form.nome.value || '').trim();
  const valor_fixo = parseFloat(form.valor_fixo.value || '0');
  const iconeFile = form.icone.files[0];
  
  if (!nome) {
    alert('⚠️ Nome do produto é obrigatório');
    return false;
  }
  
  if (isNaN(valor_fixo) || valor_fixo < 0) {
    alert('⚠️ Valor inválido');
    return false;
  }
  
  // Gerar ID antes de usar em upload
  const id_produto = 'prod_' + Date.now();
  
  let icone = '';
  if (iconeFile) {
    try {
      const ext = iconeFile.name.split('.').pop().toLowerCase();
      const fileName = `prod_${id_produto}.${ext}`;
      const arrayBuffer = await iconeFile.arrayBuffer();
      const fileData = new Uint8Array(arrayBuffer);
      
      const uploadResult = await window.upload.productImage(fileName, Array.from(fileData));
      if (uploadResult.ok) {
        icone = uploadResult.fileName;
      } else {
        alert('❌ Erro ao fazer upload da imagem: ' + uploadResult.error);
        return false;
      }
    } catch (err) {
      alert('❌ Erro ao processar imagem: ' + err);
      return false;
    }
  }
  
  window.persistencia.inserirProduto({
    id_produto,
    id_categoria,
    nome: nome.trim(),
    valor_fixo,
    icone
  })
    .then(() => {
      // Esconder formulário e mostrar botão novamente
      const formDiv = document.getElementById(`novoProdutoForm_${id_categoria}`);
      const addBtn = formDiv.nextElementSibling;
      formDiv.style.display = 'none';
      if (addBtn) addBtn.style.display = 'block';
      
      // Recarregar a visualização
      setTimeout(() => {
        activeCategoryId = id_categoria;
        renderManageCategoriesModal(id_categoria);
        carregarProdutos();
      }, 100);
    })
    .catch(err => alert('❌ Erro: ' + err));
  
  return false;
};

window.salvarProduto = async function(id_produto, form) {
  const nome = (form.nome.value || '').trim();
  const valor_fixo = parseFloat(form.valor_fixo.value || '0');
  const id_categoria = form.id_categoria ? form.id_categoria.value : activeCategoryId;
  const iconeFile = form.icone.files[0];

  if (!nome) { alert('⚠️ Nome é obrigatório'); return false; }
  if (isNaN(valor_fixo) || valor_fixo < 0) { alert('⚠️ Valor inválido'); return false; }

  // Get current product to preserve existing icone if no new file
  const prodsResp = await window.persistencia.listarProdutos();
  const currentProd = prodsResp.ok ? prodsResp.produtos?.find(p => p.id_produto === id_produto) : null;

  let icone = currentProd?.icone || '';
  if (iconeFile) {
    try {
      const ext = iconeFile.name.split('.').pop().toLowerCase();
      const fileName = `prod_${id_produto}.${ext}`;
      const arrayBuffer = await iconeFile.arrayBuffer();
      const fileData = new Uint8Array(arrayBuffer);
      
      const uploadResult = await window.upload.productImage(fileName, Array.from(fileData));
      if (uploadResult.ok) {
        icone = uploadResult.fileName;
        console.log('✅ Nova imagem salva para produto:', icone);
        // Delete old file if different and is an image
        if (currentProd?.icone && currentProd.icone !== icone && currentProd.icone.match(/\.(png|jpg|jpeg|svg)$/i)) {
          try {
            await window.fs.deleteFile(`renderer/assets/${currentProd.icone}`);
            console.log('🗑️ Imagem antiga deletada:', currentProd.icone);
          } catch (e) {
            console.warn('Não foi possível deletar imagem antiga:', e);
          }
        }
      } else {
        alert('❌ Erro ao fazer upload da imagem: ' + uploadResult.error);
        return false;
      }
    } catch (err) {
      alert('❌ Erro ao processar imagem: ' + err);
      return false;
    }
  } else {
    console.log('📝 Mantendo ícone atual do produto:', icone);
  }

  window.persistencia.editarProduto({
    id_produto,
    nome,
    valor_fixo,
    icone
  })
    .then(() => {
      setTimeout(() => {
        activeCategoryId = id_categoria || activeCategoryId;
        renderManageCategoriesModal(activeCategoryId);
        carregarProdutos();
      }, 100);
    })
    .catch(err => alert('❌ Erro: ' + err));
  return false;
};

window.removeProduto = function(id_produto) {
  if (!confirm('🗑️ Remover este produto?')) return;
  
  window.persistencia.removerProduto(id_produto)
    .then(() => {
      setTimeout(() => {
        renderManageCategoriesModal(activeCategoryId);
        carregarProdutos();
      }, 100);
    })
    .catch(err => alert('❌ Erro: ' + err));
};

// Garantir que a variável categorias seja definida globalmente
let categorias = [];

// Corrigir erro de elemento null
if (!status) {
  console.error('Erro: elemento status não encontrado no DOM. Verifique o ID ou a estrutura do HTML.');
} else {
  status.textContent = 'Carregando produtos...';
}

// ===== FUNÇÕES PARA MODAIS =====

async function atualizarResumoVendas() {
  try {
    console.log('🔄 [RENDERER] Atualizando resumo de vendas...');
    
    // Pequeno delay para garantir que os arquivos foram sincronizados
    await new Promise(resolve => setTimeout(resolve, 300));
    
    const resp = await window.persistencia.obterResumoVendas();
    if (!resp.ok) {
      console.error('❌ Erro ao buscar resumo de vendas:', resp.error);
      return;
    }
    const resumo = resp.resumo;
    if (!resumo) {
      console.error('❌ Resumo de vendas é null');
      return;
    }

    // Atualizar elementos
    const sumDia = document.getElementById('sumDia');
    const sumDiaQtd = document.getElementById('sumDiaQtd');
    const sumSemana = document.getElementById('sumSemana');
    const sumSemanaQtd = document.getElementById('sumSemanaQtd');
    const sumMes = document.getElementById('sumMes');
    const sumMesQtd = document.getElementById('sumMesQtd');
    
    if (sumDia) sumDia.textContent = `R$ ${resumo.dia.total.toFixed(2)}`;
    if (sumDiaQtd) sumDiaQtd.textContent = `${resumo.dia.qtd} vendas`;
    if (sumSemana) sumSemana.textContent = `R$ ${resumo.semana.total.toFixed(2)}`;
    if (sumSemanaQtd) sumSemanaQtd.textContent = `${resumo.semana.qtd} vendas`;
    if (sumMes) sumMes.textContent = `R$ ${resumo.mes.total.toFixed(2)}`;
    if (sumMesQtd) sumMesQtd.textContent = `${resumo.mes.qtd} vendas`;
    
    console.log('✅ [RENDERER] Resumo atualizado:', resumo);

  } catch (error) {
    console.error('❌ Erro ao atualizar resumo de vendas:', error);
  }
}

async function carregarGerenciamento() {
  if (!manageCategoriesContent) return;

  manageCategoriesContent.innerHTML = '<div style="text-align:center;padding:40px;color:#64748b;">⏳ Carregando categorias...</div>';

  try {
    const resp = await window.persistencia.listarCategorias();
    if (!resp.ok) {
      manageCategoriesContent.innerHTML = '<div style="color:#ef4444;text-align:center;padding:40px;">❌ Erro ao carregar categorias.</div>';
      return;
    }

    const categorias = resp.categorias || [];
    let html = '';

    if (categorias.length === 0) {
      html = '<div style="text-align:center;padding:40px;color:#64748b;">📂 Nenhuma categoria encontrada. Crie uma nova categoria.</div>';
    } else {
      html = '<div style="margin-bottom:20px;"><button onclick="renderManageCategoriesModal()" style="background:#10b981;color:white;border:none;padding:10px 20px;border-radius:6px;cursor:pointer;">➕ Nova Categoria</button></div>';

      categorias.forEach(cat => {
        html += `
          <div style="border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin-bottom:12px;background:white;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <h4 style="margin:0;color:#1e293b;">${cat.nome}</h4>
              <div>
                <button onclick="renderManageCategoriesModal('${cat.id_categoria}')" style="background:#3b82f6;color:white;border:none;padding:6px 12px;border-radius:4px;cursor:pointer;margin-right:8px;">✏️ Editar</button>
                <button onclick="deletarCategoria('${cat.id_categoria}')" style="background:#ef4444;color:white;border:none;padding:6px 12px;border-radius:4px;cursor:pointer;">🗑️ Excluir</button>
              </div>
            </div>
            <p style="margin:4px 0;color:#64748b;">${cat.descricao || 'Sem descrição'}</p>
            <div style="margin-top:12px;">
              <button onclick="renderManageProductsModal('${cat.id_categoria}')" style="background:#6366f1;color:white;border:none;padding:8px 16px;border-radius:6px;cursor:pointer;">📦 Gerenciar Produtos</button>
            </div>
          </div>
        `;
      });
    }

    manageCategoriesContent.innerHTML = html;
  } catch (err) {
    manageCategoriesContent.innerHTML = '<div style="color:#ef4444;text-align:center;padding:40px;">❌ Erro: ' + (err.message || err) + '</div>';
  }
}

// Função para preview do ícone do produto
window.previewProductIcon = function(productId, inputElement) {
  const file = inputElement.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      const previewImg = document.getElementById(`icon-preview-${productId}`);
      if (previewImg) {
        previewImg.src = e.target.result;
      }
    };
    reader.readAsDataURL(file);
  }
};

// Função para preview da imagem da categoria
window.previewCategoryIcon = function(categoryId, inputElement) {
  const file = inputElement.files[0];
  console.log('📸 [PREVIEW] Arquivo selecionado para categoria:', categoryId);
  console.log('  - Nome do arquivo:', file?.name);
  console.log('  - Tamanho:', file?.size, 'bytes');
  console.log('  - Tipo:', file?.type);
  if (file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      console.log('  ✅ Arquivo lido com sucesso, atualizando preview');
      const previewEl = document.getElementById(`icon-preview-${categoryId}`);
      if (previewEl) {
        // If it's currently a span (for emoji), replace with img
        if (previewEl.tagName === 'SPAN') {
          console.log('  🔄 Convertendo SPAN (emoji) para IMG');
          const img = document.createElement('img');
          img.id = previewEl.id;
          img.style.width = '32px';
          img.style.height = '32px';
          img.style.borderRadius = '6px';
          img.style.border = '1px solid #e2e8f0';
          previewEl.parentNode.replaceChild(img, previewEl);
          img.src = e.target.result;
        } else {
          console.log('  🔄 Atualizando IMG existente');
          previewEl.src = e.target.result;
        }
      } else {
        console.error('  ❌ Elemento de preview não encontrado:', `icon-preview-${categoryId}`);
      }
    };
    reader.readAsDataURL(file);
  } else {
    console.warn('  ⚠️ Nenhum arquivo foi selecionado');
  }
};

// ============================================
// CONTROLE DE RPA - SINCRONIZAÇÃO AUTOMÁTICA
// ============================================

let rpaEmAndamento = false;

// Função para mostrar notificações visuais
function showNotification(message, type = 'info') {
  console.log('🔔 Mostrando notificação:', message, type);
  const container = document.getElementById('notificationContainer');
  if (!container) {
    console.error('❌ Container de notificações não encontrado!');
    return;
  }

  const notification = document.createElement('div');
  notification.className = `notification ${type}`;
  
  const iconMap = {
    success: '✅',
    error: '❌',
    warning: '⚠️',
    info: 'ℹ️'
  };

  notification.innerHTML = `
    <div class="notification-icon">${iconMap[type] || iconMap.info}</div>
    <div class="notification-content">
      <div class="notification-message">${message}</div>
    </div>
    <button class="notification-close" onclick="this.parentElement.remove()">×</button>
  `;

  container.appendChild(notification);

  // Auto-remover após 5 segundos
  setTimeout(() => {
    if (notification.parentElement) {
      notification.classList.add('hiding');
      setTimeout(() => notification.remove(), 300);
    }
  }, 5000);
}

// Função para atualizar status visual do RPA
function atualizarStatusRPA(rpaStatus, mensagem, tipo = 'info') {
  if (!rpaStatus) return;
  
  const cores = {
    info: '#3b82f6',
    success: '#10b981',
    error: '#ef4444',
    warning: '#f59e0b'
  };
  
  rpaStatus.style.color = cores[tipo] || cores.info;
  rpaStatus.textContent = mensagem;
}

// Função para controlar estado do botão RPA
function setRPABotaoEstado(btnIniciarRPA, ativo) {
  if (!btnIniciarRPA) return;
  
  const icone = btnIniciarRPA.querySelector('.rpa-icon');
  const texto = btnIniciarRPA.querySelector('.rpa-text');
  const spinner = btnIniciarRPA.querySelector('.rpa-spinner');
  
  if (ativo) {
    btnIniciarRPA.disabled = true;
    btnIniciarRPA.style.opacity = '0.6';
    if (icone) icone.style.display = 'none';
    if (spinner) spinner.style.display = 'inline';
    if (texto) texto.textContent = 'Processando...';
  } else {
    btnIniciarRPA.disabled = false;
    btnIniciarRPA.style.opacity = '1';
    if (icone) icone.style.display = 'inline';
    if (spinner) spinner.style.display = 'none';
    if (texto) texto.textContent = 'Iniciar Lançamento RPA';
  }
}

// Função principal de sincronização RPA
async function iniciarSincronizacaoRPA(btnIniciarRPA, rpaStatus) {
  if (rpaEmAndamento) {
    showNotification('⚠️ RPA já está em andamento', 'warning');
    return;
  }

  try {
    rpaEmAndamento = true;
    setRPABotaoEstado(btnIniciarRPA, true);
    atualizarStatusRPA(rpaStatus, '🔍 Verificando vendas pendentes...', 'info');

    // Obter vendas pendentes
    const resultado = await window.ipcRenderer.invoke('rpa:obter-vendas-pendentes');
    
    if (!resultado.ok) {
      throw new Error(resultado.error || 'Erro ao obter vendas pendentes');
    }

    const vendas = resultado.vendas || [];
    
    if (vendas.length === 0) {
      atualizarStatusRPA(rpaStatus, '✅ Nenhuma venda pendente', 'success');
      showNotification('✅ Não há vendas pendentes para processar', 'success');
      return;
    }

    atualizarStatusRPA(rpaStatus, `📋 ${vendas.length} venda(s) pendente(s) encontrada(s)`, 'info');
    showNotification(`🤖 Processando ${vendas.length} venda(s)...`, 'info');

    let processadas = 0;
    let erros = 0;

    // Processar cada venda com delay
    for (let i = 0; i < vendas.length; i++) {
      const venda = vendas[i];
      const progresso = `${i + 1}/${vendas.length}`;
      
      atualizarStatusRPA(rpaStatus, `⏳ [${progresso}] Lançando ${venda.produto}...`, 'info');
      
      try {
        const res = await window.ipcRenderer.invoke('rpa:processar-venda', venda.id_venda);
        
        if (res.ok && res.processada) {
          processadas++;
          atualizarStatusRPA(rpaStatus, `✅ [${progresso}] ${venda.produto} lançado`, 'success');
        } else {
          erros++;
          atualizarStatusRPA(rpaStatus, `⚠️ [${progresso}] ${venda.produto} não processado`, 'warning');
        }
      } catch (err) {
        erros++;
        console.error('Erro ao processar venda:', err);
        atualizarStatusRPA(rpaStatus, `❌ [${progresso}] Erro: ${err.message}`, 'error');
      }
      
      // Pequeno delay entre vendas para não sobrecarregar
      if (i < vendas.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
    }

    // Resumo final
    const mensagemFinal = `✅ Concluído: ${processadas} processada(s), ${erros} erro(s)`;
    atualizarStatusRPA(rpaStatus, mensagemFinal, erros > 0 ? 'warning' : 'success');
    showNotification(mensagemFinal, erros > 0 ? 'warning' : 'success');
    
    // Atualizar vendas recentes
    await carregarVendasRecentes();
    
    // Atualizar resumo de vendas após processamento RPA
    await atualizarResumoVendas();

  } catch (err) {
    console.error('Erro no processo RPA:', err);
    atualizarStatusRPA(rpaStatus, '❌ Erro: ' + err.message, 'error');
    showNotification('❌ Erro no processo RPA: ' + err.message, 'error');
  } finally {
    rpaEmAndamento = false;
    setRPABotaoEstado(btnIniciarRPA, false);
  }
}

// Adicionar listener ao botão RPA quando DOM estiver pronto
document.addEventListener('DOMContentLoaded', function() {
  console.log('📄 DOM carregado, inicializando botão RPA');
  
  const btnIniciarRPA = document.getElementById('btnIniciarRPA');
  const rpaStatus = document.getElementById('rpaStatus');
  
  if (btnIniciarRPA) {
    console.log('🤖 Botão RPA encontrado, adicionando listener');
    btnIniciarRPA.addEventListener('click', () => iniciarSincronizacaoRPA(btnIniciarRPA, rpaStatus));
  } else {
    console.error('❌ Botão RPA não encontrado no DOM!');
  }
  
  // Verificar se showNotification está definida
  if (typeof showNotification === 'function') {
    console.log('✅ Função showNotification está definida');
  } else {
    console.error('❌ Função showNotification não está definida!');
  }
});

