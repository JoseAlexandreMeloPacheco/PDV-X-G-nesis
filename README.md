# PDV-X-Gênesis

## Descrição
PDV-X-Gênesis é um sistema de Ponto de Venda (PDV) desenvolvido em Electron para gestão de vendas em contextos religiosos. O sistema permite o registro de vendas, categorias de produtos/serviços, sincronização bidirecional, simulação RPA e relatórios.

## Funcionalidades Principais
- **Registro de Vendas**: Interface para registrar vendas com categorias específicas (Batismo, Crisma, Matrimônio, Missa, Dízimo, Doações, etc.).
- **Gestão de Categorias**: Organização de produtos e serviços por categorias visuais.
- **Sincronização**: Sincronização bidirecional entre dados locais e externos.
- **Simulação RPA**: Ferramentas para simular processos automatizados.
- **Relatórios**: Geração de relatórios finais e exportação para Excel.
- **Banco de Dados**: Persistência de dados usando SQLite e Excel.
- **Scripts de Teste**: Diversos scripts para testar funcionalidades, sincronização, fluxo real, etc.

## Estrutura do Projeto
- `main.js`: Processo principal do Electron.
- `preload.js`: Script de preload para segurança.
- `renderer/`: Interface do usuário (HTML, JS, CSS).
- `dados/`: Arquivos de dados (SQLite, Excel).
- `scripts/`: Scripts utilitários e de teste.
- `src/`: Código fonte modular (log, persistência, RPA, sincronização).

## Instalação
1. Certifique-se de ter Node.js instalado (versão 14 ou superior).
2. Clone o repositório: `git clone https://github.com/JoseAlexandreMeloPacheco/PDV-X-G-nesis.git`
3. Navegue para a pasta: `cd pdv-electron`
4. Instale as dependências: `npm install`
5. Execute o aplicativo: `npm start`

## Uso
- Inicie o aplicativo com `npm start`.
- Na interface, selecione categorias e registre vendas.
- Use os scripts em `scripts/` para testes e manutenção (ex: `node scripts/test-fluxo-real.js`).
- Para sincronização, execute `node scripts/test-sincronizacao.js`.

## Scripts Disponíveis
- `check_categories.js`: Verifica categorias.
- `check_pendentes.js`: Verifica vendas pendentes.
- `clean_banco.js`: Limpa banco de dados.
- `relatorio-final.js`: Gera relatório final.
- `test-fluxo-real.js`: Testa fluxo completo.
- E muitos outros para debugging e simulação.

## Desenvolvimento
- Para contribuir, faça fork do repositório e envie pull requests.
- Use `npm run dev` para desenvolvimento (se configurado).
- Testes: Execute os scripts de teste individualmente.

## Tecnologias
- Electron
- Node.js
- SQLite
- Excel (via bibliotecas)
- HTML/CSS/JS para interface

## Licença
Este projeto é de uso interno. Consulte o proprietário para permissões.

## Contato
Para dúvidas, entre em contato com o desenvolvedor.