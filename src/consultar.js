#!/usr/bin/env node
// CLI de consulta: busca uma NFS-e pela chave de acesso (50 dígitos).
//
// Uso: node src/consultar.js <chaveDeAcesso>

import { config } from './config.js';
import { carregarCertificado } from './certificado.js';
import { consultarNfse } from './client.js';

async function main() {
  const chave = process.argv[2];
  if (!chave) throw new Error('Informe a chave de acesso. Ex.: node src/consultar.js 3550308...');
  if (!config.certificado.caminho) throw new Error('Defina NFSE_CERT_PATH no .env (caminho do .pfx).');

  const cert = carregarCertificado(config.certificado.caminho, config.certificado.senha);
  console.log(`Ambiente: ${config.ambiente} | Consultando ${chave}...`);

  const resp = await consultarNfse(chave, cert);
  console.log(`HTTP ${resp.status}`);
  console.log(JSON.stringify(resp.json ?? resp.texto, null, 2));
  if (resp.status < 200 || resp.status >= 300) process.exitCode = 1;
}

main().catch((e) => {
  console.error('Erro:', e.message);
  process.exitCode = 1;
});
