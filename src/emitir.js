#!/usr/bin/env node
// CLI de emissão: lê uma "nota" (JSON) -> monta a DPS -> assina -> envia -> salva a NFS-e.
//
// Uso:
//   node src/emitir.js notas/exemplo.json           # emite de verdade
//   node src/emitir.js notas/exemplo.json --dry-run  # só monta o XML (não assina, não envia)

import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { config } from './config.js';
import { construirDps } from './dps.js';
import { carregarCertificado } from './certificado.js';
import { assinarDps } from './assinar.js';
import { enviarDps } from './client.js';

function carregarNota(caminho) {
  if (!caminho) throw new Error('Informe o caminho do arquivo da nota. Ex.: node src/emitir.js notas/exemplo.json');
  if (!existsSync(caminho)) throw new Error(`Arquivo da nota não encontrado: ${caminho}`);
  const nota = JSON.parse(readFileSync(caminho, 'utf8'));

  // Prestador pode vir de um emitente.json compartilhado, evitando repetição.
  if (!nota.prestador) {
    const emitentePath = resolve(process.cwd(), 'emitente.json');
    if (existsSync(emitentePath)) {
      nota.prestador = JSON.parse(readFileSync(emitentePath, 'utf8'));
    }
  }
  return nota;
}

function salvar(nomeArquivo, conteudo) {
  mkdirSync(config.pastaSaida, { recursive: true });
  const destino = join(config.pastaSaida, nomeArquivo);
  writeFileSync(destino, conteudo);
  return destino;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const caminhoNota = args.find((a) => !a.startsWith('--'));
  const nota = carregarNota(caminhoNota);

  console.log(`Ambiente: ${config.ambiente} (tpAmb=${config.tpAmb})`);

  // 1) Monta a DPS
  const { xml, id } = construirDps(nota);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const xmlPath = salvar(`dps-${id}-${stamp}.xml`, xml);
  console.log(`DPS montada (Id=${id})\n  -> ${xmlPath}`);

  if (dryRun) {
    console.log('\n[--dry-run] XML montado, mas NÃO assinado e NÃO enviado.');
    console.log('Valide este XML contra o XSD oficial antes de emitir de verdade.');
    return;
  }

  // 2) Assina com o certificado A1
  if (!config.certificado.caminho) throw new Error('Defina NFSE_CERT_PATH no .env (caminho do .pfx).');
  const cert = carregarCertificado(config.certificado.caminho, config.certificado.senha);
  console.log(`Certificado: ${cert.titular} (válido até ${cert.validade.toISOString().slice(0, 10)})`);

  const xmlAssinado = assinarDps(xml, id, cert.chavePrivadaPem, cert.certificadoPem);
  const assinadoPath = salvar(`dps-assinada-${id}-${stamp}.xml`, xmlAssinado);
  console.log(`DPS assinada -> ${assinadoPath}`);

  // 3) Envia à API
  console.log('Enviando à API do Sefin Nacional...');
  const resp = await enviarDps(xmlAssinado, cert);

  salvar(`resposta-${id}-${stamp}.json`, JSON.stringify(resp.json ?? resp.texto, null, 2));

  if (resp.status >= 200 && resp.status < 300) {
    const chave = resp.json?.chaveAcesso || resp.json?.chNFSe || '(veja a resposta salva)';
    console.log(`\n✅ NFS-e emitida! Chave de acesso: ${chave}`);
    if (resp.json?.nfseXmlGZipB64) {
      console.log('XML da NFS-e retornado no campo nfseXmlGZipB64 (base64+gzip).');
    }
  } else {
    console.error(`\n❌ Falha (HTTP ${resp.status}). Detalhes salvos na pasta ${config.pastaSaida}.`);
    if (resp.json) console.error(JSON.stringify(resp.json, null, 2));
    else console.error(resp.texto);
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error('Erro:', e.message);
  process.exitCode = 1;
});
