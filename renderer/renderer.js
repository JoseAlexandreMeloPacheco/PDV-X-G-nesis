const quantidadeInput = document.getElementById('quantidade');
const valorInput = document.getElementById('valorUnitario');
const observacoesInput = document.getElementById('observacoes');
const btnRegistrar = document.getElementById('btnRegistrar');
const btnSimular = document.getElementById('btnSimular');
const status = document.getElementById('status');
const vendasRecentesDiv = document.getElementById('vendasRecentes');
const categoriesDiv = document.getElementById('categories');
const productsGrid = document.getElementById('productsGrid');
const selectedProductDiv = document.getElementById('selectedProduct');
const productSearch = document.getElementById('productSearch');

let allProducts = [];
let currentCategory = null;
let selectedProduct = null;
let productGroups = {};
let categoriesList = [];

function formatPrice(v) { return Number(v || 0).toFixed(2); }

async function carregarProdutos() {
  status.textContent = 'Carregando produtos...';
  const resp = await window.persistencia.listarProdutos();
  if (!resp.ok) {
    status.textContent = 'Erro ao listar produtos: ' + resp.error;
    return;
  }

  allProducts = resp.produtos || [];

  // Agrupar por categoria
  const groups = {};
  allProducts.forEach(p => {
    const cat = p.categoria_nome || p.id_categoria || 'Outros';
    if (!groups[cat]) groups[cat] = [];
    groups[cat].push(p);
  });

  // Render categories
  categoriesDiv.innerHTML = '';
  Object.keys(groups).forEach((cat, idx) => {
    const btn = document.createElement('button');
    btn.textContent = cat;
    btn.className = idx === 0 ? 'active' : '';
    btn.dataset.idx = String(idx);
    btn.addEventListener('click', () => {
      currentCategory = cat; renderProducts(groups[cat]);
      Array.from(categoriesDiv.children).forEach(c=>c.classList.remove('active'));
      btn.classList.add('active');
    });
    categoriesDiv.appendChild(btn);
  });

  productGroups = groups;
  categoriesList = Object.keys(groups || {});

  // Default first category
  const firstCat = Object.keys(groups)[0];
  currentCategory = firstCat;
  if (firstCat) renderProducts(groups[firstCat]);

  status.textContent = 'Pronto';
}

function filterAndRender() {
  const term = (productSearch && productSearch.value || '').trim().toLowerCase();
  if (!currentCategory) {
    // render all groups flattened filtered
    let items = allProducts.slice();
    if (term) items = items.filter(p => (p.nome||'').toLowerCase().includes(term));
    renderProducts(items);
    return;
  }
  const items = (productGroups[currentCategory] || []).filter(p => {
    if (!term) return true;
    return (p.nome||'').toLowerCase().includes(term) || (p.id_produto||'').toLowerCase().includes(term);
  });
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
    }

    productsGrid.appendChild(card);
  });
}

// wire search input
if (productSearch) {
  productSearch.addEventListener('input', () => { filterAndRender(); });
  productSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { productSearch.value = ''; filterAndRender(); }
  });
}

async function carregarVendasRecentes() {
  vendasRecentesDiv.textContent = 'Carregando...';
  const resp = await window.persistencia.listarVendasRecentes(10);
  if (!resp.ok) {
    vendasRecentesDiv.textContent = 'Erro: ' + resp.error;
    return;
  }

  vendasRecentesDiv.innerHTML = '';
  if (!resp.vendas || resp.vendas.length === 0) {
    vendasRecentesDiv.textContent = 'Sem vendas recentes';
    return;
  }
  resp.vendas.forEach(v => {
    const item = document.createElement('div');
    item.className = 'recent-item';
    item.innerHTML = `${v.data_hora} — <b>${v.produto_nome||v.produto}</b> x ${v.quantidade} — R$ ${Number(v.valor_subtotal).toFixed(2)}`;
    vendasRecentesDiv.appendChild(item);
  });
}

btnRegistrar.addEventListener('click', async () => {
  if (!selectedProduct) { status.textContent = 'Selecione um produto clicando em um card.'; return; }
  const id_produto = selectedProduct.id_produto;
  const quantidade = Number(quantidadeInput.value || 1);
  const valor_unitario = Number(valorInput.value || selectedProduct.valor_fixo || 0);
  const observacoes = observacoesInput.value || '';

  if (!Number.isInteger(quantidade) || quantidade <= 0) { status.textContent = 'Quantidade inválida'; return; }

  status.textContent = 'Registrando venda...';

  const vendaDados = { id_produto, quantidade, valor_unitario, observacoes, usuario: 'operador' };
  const resp = await window.persistencia.registrarVenda(vendaDados);
  if (!resp.ok) {
    status.textContent = 'Erro ao registrar: ' + resp.error;
    return;
  }

  if (resp.id) {
    status.textContent = 'Venda registrada: ' + resp.id;
    carregarVendasRecentes();
  } else {
    status.textContent = 'Falha ao registrar venda';
  }
});

btnSimular.addEventListener('click', async () => {
  status.textContent = 'Executando simulador...';
  const r = await window.simulador.run();
  if (!r.ok) {
    status.textContent = 'Erro simulador: ' + r.error;
    return;
  }
  status.textContent = 'Simulador concluído. Sucessos: ' + (r.rel && r.rel.estatisticas ? r.rel.estatisticas.sucessos : 'N/A');
  carregarVendasRecentes();
});

window.addEventListener('DOMContentLoaded', async () => {
  await carregarProdutos();
  await carregarVendasRecentes();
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

  // Numbers 1..9 -> select category
  if (!e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key)) {
    const idx = Number(e.key) - 1;
    const btn = categoriesDiv.children[idx];
    if (btn) { btn.click(); btn.focus(); }
    return;
  }

  // '/' focus search
  if (e.key === '/' && !(e.metaKey||e.ctrlKey||e.altKey)) {
    e.preventDefault(); if (productSearch) productSearch.focus();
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
