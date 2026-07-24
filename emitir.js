#!/usr/bin/env node
const path = require('node:path');
const { chromium } = require('playwright');
const { loadEnvConfig, loadClientes, getCliente } = require('./src/config');
const { parseCliArgs } = require('./src/args');
const { login } = require('./src/auth');
const { resolverClasse, criarEmitir } = require('./src/emitir/factory');
const { confirmarEmissao } = require('./src/review');

async function main() {
  try {
    process.loadEnvFile(path.join(__dirname, '.env'));
  } catch (err) {
    throw new Error(`Não foi possível ler .env (copie .env.example para .env): ${err.message}`);
  }
  const config = loadEnvConfig(process.env);
  const clientes = loadClientes(path.join(__dirname, 'clientes.json'));

  const { clienteId, valor, valorEstrangeiro, moeda, invoice } = parseCliArgs(process.argv.slice(2));
  const cliente = getCliente(clientes, clienteId);
  if (cliente.tipo === 'internacional' && (valorEstrangeiro === undefined || !moeda || !invoice)) {
    throw new Error(
      'Cliente internacional requer --valor-estrangeiro, --moeda e --invoice (ex: --valor-estrangeiro 100.00 --moeda 840 --invoice INV-2026-001)'
    );
  }
  const Classe = resolverClasse(cliente.tipo);
  const servico = Classe.montarServico({ config, valor, valorEstrangeiro, moeda, invoice });
  const emissao = criarEmitir({ config, cliente, servico });

  // Visivel (nao headless) de proposito: facilita acompanhar e depurar o fluxo
  // enquanto ainda estamos validando-o ao vivo. Trocar para true quando o fluxo
  // estiver estavel e for rodar sem supervisao.
  const browser = await chromium.launch({ headless: false });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    // Sem handler, o Playwright cancela automaticamente qualquer dialog nativo
    // (confirm/alert) em vez de aceitar - o que cancelaria silenciosamente a
    // emissão se o site pedir confirmação via window.confirm().
    page.on('dialog', (dialog) => dialog.accept());

    try {
      await login(page, config);
      await emissao.preencherTomador(page);
      await emissao.preencherServico(page);
      await emissao.preencherTributacao(page);

      const screenshotPath = path.join(__dirname, 'debug', `revisao-${Date.now()}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: true });

      const confirmado = await confirmarEmissao({ cliente, servico, screenshotPath });
      if (!confirmado) {
        console.log('Emissão cancelada. Nada foi enviado.');
        return;
      }

      await page.locator('#btnProsseguir').first().click({ timeout: 10000 });
      await page.waitForLoadState('networkidle');

      // Se o botão "Emitir NFS-e" ainda estiver na tela, a emissão não foi
      // efetivada (ex: um dialog de confirmação foi cancelado) - sem essa
      // checagem o script reportaria sucesso mesmo sem nada ter sido enviado.
      const aindaNaTelaDeEmissao = await page.locator('#btnProsseguir').count();
      if (aindaNaTelaDeEmissao > 0) {
        throw new Error(
          'A tela de emissão continua a mesma após o clique - a NFS-e provavelmente não foi enviada.'
        );
      }

      const sucessoPath = path.join(__dirname, 'debug', `sucesso-${Date.now()}.png`);
      await page.screenshot({ path: sucessoPath, fullPage: true });
      console.log('NFS-e emitida. URL final:', page.url());
      console.log(`Screenshot salvo em: ${sucessoPath}`);
    } catch (err) {
      const debugPath = path.join(__dirname, 'debug', `erro-${Date.now()}.png`);
      await page.screenshot({ path: debugPath, fullPage: true }).catch(() => {});
      console.error(`Erro: ${err.message}`);
      console.error(`Screenshot salvo em: ${debugPath}`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(`Erro fatal: ${err.message}`);
  process.exitCode = 1;
});
