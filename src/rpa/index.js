const { chromium } = require('playwright');

async function verifyLogin(params = {}){
  const urlLogin = params.urlLogin;
  const selectors = params.selectors || {};
  const usuario = params.usuario || '';
  const senha = params.senha || '';
  const timeouts = params.timeouts || { login_timeout: 20000, elemento_timeout: 5000 };

  if (!urlLogin) return { success: false, message: 'urlLogin não fornecida' };

  try {
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    await page.goto(urlLogin, { timeout: timeouts.login_timeout });

    // Preencher usuário
    if (selectors.campo_usuario) {
      const elUser = page.locator(selectors.campo_usuario);
      await elUser.waitFor({ state: 'visible', timeout: timeouts.elemento_timeout }).catch(()=>{});
      await elUser.fill('');
      if (usuario) await elUser.type(usuario, { delay: 100 });
    }

    // Preencher senha
    if (selectors.campo_senha) {
      const elPass = page.locator(selectors.campo_senha);
      await elPass.waitFor({ state: 'visible', timeout: timeouts.elemento_timeout }).catch(()=>{});
      await elPass.fill('');
      if (senha) await elPass.type(senha, { delay: 100 });
    }

    // Clicar botão
    if (selectors.botao_login) {
      const elBtn = page.locator(selectors.botao_login);
      await elBtn.waitFor({ state: 'visible', timeout: timeouts.elemento_timeout }).catch(()=>{});
      await elBtn.click();
    }

    // Aguardar carregamento
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(()=>{});

    // Verificar sucesso por seletor
    if (selectors.elemento_sucesso) {
      try {
        const elSuccess = page.locator(selectors.elemento_sucesso);
        await elSuccess.waitFor({ state: 'visible', timeout: 5000 });
        await browser.close();
        return { success: true };
      } catch (e) {
        // tentar verificar mensagem de erro
        try {
          const elError = page.locator(selectors.elemento_erro || '');
          if (await elError.isVisible()){
            const txt = await elError.textContent();
            await browser.close();
            return { success: false, message: txt };
          }
        } catch {}

        // fallback: checar URL
        if (page.url() && !page.url().includes('/login')){
          await browser.close();
          return { success: true };
        }

        await browser.close();
        return { success: false, message: 'Elemento de sucesso não encontrado' };
      }
    }

    // Sem seletor de sucesso: checar se navegado
    if (page.url() && !page.url().includes('/login')){
      await browser.close();
      return { success: true };
    }

    await browser.close();
    return { success: false, message: 'Não foi possível confirmar login' };
  } catch (err) {
    return { success: false, message: String(err) };
  }
}

async function simulateProcess(args = {}){
  // Stub: comportamento inicial do simulador (pode ser expandido)
  // Ex.: args.excelPath, args.options
  return { message: 'simulateProcess stub - implementar leitura/escrita de Excel em Node' };
}

module.exports = { verifyLogin, simulateProcess };
