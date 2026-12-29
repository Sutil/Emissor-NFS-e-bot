const LOGIN_URL = 'https://www.nfse.gov.br/EmissorNacional/Login';

async function login(page, { login, senha }) {
  await page.goto(LOGIN_URL);
  await page.fill('#Inscricao', login);
  await page.fill('#Senha', senha);
  await page.click('button:has-text("Entrar")');
  try {
    await page.waitForURL((url) => !url.toString().includes('/Login'), { timeout: 30000 });
  } catch (err) {
    throw new Error(
      'Login falhou: a página continuou em /Login após 30s. Verifique NFSE_LOGIN e NFSE_SENHA no .env.'
    );
  }
}

module.exports = { login, LOGIN_URL };
