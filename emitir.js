#!/usr/bin/env node
const path = require('node:path');
const { chromium } = require('playwright');
const { loadEnvConfig, loadClientes, getCliente } = require('./src/config');
const { montarServico } = require('./src/servico');
const { parseCliArgs } = require('./src/args');
const { login } = require('./src/auth');
const { preencherTomador, preencherServico, preencherTributacao } = require('./src/wizard');
const { confirmarEmissao } = require('./src/review');

async function main() {
  try {
    process.loadEnvFile(path.join(__dirname, '.env'));
  } catch (err) {
    throw new Error(`Não foi possível ler .env (copie .env.example para .env): ${err.message}`);
  }
  const config = loadEnvConfig(process.env);
  const clientes = loadClientes(path.join(__dirname, 'clientes.json'));

  const { clienteId, valor, valorEstrangeiro, moeda } = parseCliArgs(process.argv.slice(2));
  const cliente = getCliente(clientes, clienteId);
  if (cliente.tipo === 'internacional' && (valorEstrangeiro === undefined || !moeda)) {
    throw new Error(
      'Cliente internacional requer --valor-estrangeiro e --moeda (ex: --valor-estrangeiro 100.00 --moeda 840 para USD)'
    );
  }
  const servico = montarServico({ config, cliente, valor, valorEstrangeiro, moeda });

  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    try {
      await login(page, config);
      await preencherTomador(page, cliente);
      await preencherServico(page, config, cliente, servico);
      await preencherTributacao(page, config, cliente, servico);

      const screenshotPath = path.join(__dirname, 'debug', `revisao-${Date.now()}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: true });

      const confirmado = await confirmarEmissao({ cliente, servico, screenshotPath });
      if (!confirmado) {
        console.log('Emissão cancelada. Nada foi enviado.');
        return;
      }

      await page.click('button:has-text("Emitir NFS-e")');
      await page.waitForLoadState('networkidle');
      console.log('NFS-e emitida. URL final:', page.url());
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
