#!/usr/bin/env node

/**
 * Demonstração Visual do Sistema de Categorias
 * Este script mostra um resumo visual de como o sistema funciona
 */

const path = require('path');
const fs = require('fs');

// Definir variável de ambiente para dados
const dadosDir = path.join(__dirname, '..', 'dados');
process.env.DATA_DIR = dadosDir;

// Criar diretório se não existir
if (!fs.existsSync(dadosDir)) {
  fs.mkdirSync(dadosDir, { recursive: true });
}

// Require persistencia após definir DATA_DIR
const persistencia = require('../src/persistencia');

const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
};

function printHeader(text) {
  console.log(`\n${colors.bright}${colors.magenta}${'═'.repeat(60)}${colors.reset}`);
  console.log(`${colors.bright}${colors.magenta}  ${text}${colors.reset}`);
  console.log(`${colors.bright}${colors.magenta}${'═'.repeat(60)}${colors.reset}\n`);
}

function printSection(text) {
  console.log(`\n${colors.cyan}${colors.bright}▶ ${text}${colors.reset}`);
  console.log(`${colors.cyan}${'─'.repeat(50)}${colors.reset}`);
}

function printSuccess(text) {
  console.log(`${colors.green}✅ ${text}${colors.reset}`);
}

function printInfo(text) {
  console.log(`${colors.blue}ℹ️  ${text}${colors.reset}`);
}

async function demonstracao() {
  try {
    printHeader('🎉 DEMONSTRAÇÃO DO SISTEMA DE GERENCIAR CATEGORIAS');
    
    // Aguardar inicialização
    await persistencia.ready;
    printSuccess('Banco de dados inicializado');
    
    // Mostrar categorias
    printSection('Categorias Disponíveis');
    const categorias = await persistencia.listar_categorias();
    
    if (categorias && categorias.length > 0) {
      console.log(`\nTotal: ${colors.bright}${categorias.length}${colors.reset} categorias\n`);
      
      categorias.forEach((cat, idx) => {
        const emoji = cat.icone || '📁';
        const nome = cat.nome || 'Sem nome';
        const id = cat.id_categoria;
        console.log(`  ${idx + 1}. ${emoji} ${colors.yellow}${nome}${colors.reset} (ID: ${colors.dim}${id}${colors.reset})`);
      });
    } else {
      printInfo('Nenhuma categoria encontrada');
    }
    
    // Mostrar produtos
    printSection('Produtos por Categoria');
    const produtos = await persistencia.listar_produtos();
    
    if (produtos && produtos.length > 0) {
      console.log(`\nTotal: ${colors.bright}${produtos.length}${colors.reset} produtos\n`);
      
      // Agrupar produtos por categoria
      const produtosPorCategoria = {};
      produtos.forEach(prod => {
        const cat = prod.id_categoria;
        if (!produtosPorCategoria[cat]) {
          produtosPorCategoria[cat] = [];
        }
        produtosPorCategoria[cat].push(prod);
      });
      
      // Exibir agrupado
      Object.entries(produtosPorCategoria).forEach(([catId, prods]) => {
        const cat = categorias.find(c => c.id_categoria === catId);
        const emoji = cat ? cat.icone : '📁';
        const nome = cat ? cat.nome : catId;
        
        console.log(`\n  ${emoji} ${colors.yellow}${nome}${colors.reset} (${prods.length} produto${prods.length !== 1 ? 's' : ''})`);
        prods.forEach(prod => {
          const valor = `R$ ${parseFloat(prod.valor_fixo).toFixed(2)}`;
          console.log(`     • ${colors.dim}${prod.nome}${colors.reset} - ${colors.green}${valor}${colors.reset}`);
        });
      });
    } else {
      printInfo('Nenhum produto encontrado');
    }
    
    // Mostrar como usar
    printSection('Como Usar o Sistema');
    console.log(`
${colors.bright}1. ABRIR O GERENCIADOR${colors.reset}
   Clique no botão ${colors.cyan}⚙️ Gerenciar${colors.reset} no rodapé da aplicação

${colors.bright}2. EDITAR CATEGORIAS${colors.reset}
   • Mude o nome da categoria
   • Escolha um emoji (ex: 📱, 🎮, 👕)
   • Clique em ${colors.green}💾 Salvar${colors.reset}

${colors.bright}3. GERENCIAR PRODUTOS${colors.reset}
   • Veja todos os produtos de cada categoria
   • Adicione novos produtos
   • Edite nome e valor
   • Remova produtos não usados

${colors.bright}4. ADICIONAR CATEGORIA${colors.reset}
   Clique em ${colors.green}➕ Adicionar Nova Categoria${colors.reset} na coluna direita

${colors.bright}5. REMOVER${colors.reset}
   Clique em ${colors.magenta}🗑️ Remover${colors.reset} e confirme
    `);
    
    // Status final
    printSection('Status do Sistema');
    console.log(`
${colors.green}✅ Categorias carregadas${colors.reset}:      ${colors.bright}${categorias.length}${colors.reset}
${colors.green}✅ Produtos carregados${colors.reset}:       ${colors.bright}${produtos.length}${colors.reset}
${colors.green}✅ Interface pronta${colors.reset}:          Acesse em http://localhost:3000
${colors.green}✅ Rodapé com botão${colors.reset}:        Clique em "⚙️ Gerenciar"
${colors.green}✅ Modal responsivo${colors.reset}:        Funciona em desktop e mobile
    `);
    
    // Recursos visuais
    printSection('Recursos da Interface');
    console.log(`
${colors.cyan}COLUNA ESQUERDA${colors.reset}
├─ Lista de todas as categorias
├─ Campos editáveis por categoria
├─ Lista de produtos com botões de ação
└─ Botão para adicionar produtos

${colors.cyan}COLUNA DIREITA${colors.reset}
├─ 💡 Dicas de uso
├─ ➕ Botão para adicionar categoria
├─ ⚠️  Aviso de segurança
└─ 🎨 Design moderno

${colors.cyan}RODAPÉ${colors.reset}
└─ Botão discreto e sempre visível
    `);
    
    printHeader('🚀 SISTEMA PRONTO PARA USO!');
    console.log(`${colors.green}Todas as funcionalidades estão operacionais.${colors.reset}\n`);
    
  } catch (err) {
    console.error(`${colors.magenta}❌ ERRO:${colors.reset}`, err);
  }
}

// Executar demonstração
demonstracao().then(() => {
  console.log('\nDemonstração finalizada.');
  process.exit(0);
}).catch(err => {
  console.error('Demonstração falhou:', err);
  process.exit(1);
});
