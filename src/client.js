// Cliente HTTP da API do Contribuinte (Sefin Nacional).
//
// Dois pontos importantes confirmados no funcionamento do Padrão Nacional:
//  1. O XML da DPS assinado é COMPACTADO com gzip e codificado em base64 antes
//     de ir no corpo JSON (campo dpsXmlGZipB64).
//  2. A chamada é autenticada por mTLS: o MESMO certificado A1 é apresentado
//     como certificado de cliente na conexão TLS.
//
// Os nomes de campos/rotas devem ser conferidos no Swagger oficial; ficam
// isolados aqui e são fáceis de ajustar.

import https from 'node:https';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { config, endpoint } from './config.js';

// CA extra opcional (ex.: cadeia ICP-Brasil) para validar o certificado do servidor.
const caExtra = process.env.NFSE_CA_PATH ? readFileSync(process.env.NFSE_CA_PATH) : undefined;

export function gzipBase64(xml) {
  return gzipSync(Buffer.from(xml, 'utf8')).toString('base64');
}

function agente(cert) {
  return new https.Agent({
    pfx: cert.pfxDer,
    passphrase: cert.senha,
    keepAlive: true,
    // Se a API usar cadeia ICP-Brasil não reconhecida pelo Node, aponte
    // NFSE_CA_PATH para o PEM da cadeia. Nunca desative a verificação.
    ca: caExtra,
  });
}

function requisicao(metodo, url, cert, corpoObj) {
  const corpo = corpoObj ? Buffer.from(JSON.stringify(corpoObj)) : null;
  const u = new URL(url);
  const opts = {
    method: metodo,
    hostname: u.hostname,
    port: u.port || 443,
    path: u.pathname + u.search,
    agent: agente(cert),
    headers: {
      Accept: 'application/json',
      ...(corpo
        ? { 'Content-Type': 'application/json', 'Content-Length': corpo.length }
        : {}),
    },
  };

  return new Promise((resolve, reject) => {
    const req = https.request(opts, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const texto = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = texto ? JSON.parse(texto) : null;
        } catch {
          /* resposta não-JSON */
        }
        resolve({ status: res.statusCode, json, texto });
      });
    });
    req.on('error', reject);
    if (corpo) req.write(corpo);
    req.end();
  });
}

/** Envia a DPS assinada e recebe a NFS-e. */
export async function enviarDps(xmlAssinado, cert) {
  const corpo = { dpsXmlGZipB64: gzipBase64(xmlAssinado) };
  return requisicao('POST', endpoint('/nfse'), cert, corpo);
}

/** Consulta uma NFS-e pela chave de acesso (50 dígitos). */
export async function consultarNfse(chaveAcesso, cert) {
  return requisicao('GET', endpoint(`/nfse/${chaveAcesso}`), cert);
}

/** Baixa a DANFSe (PDF) pela chave de acesso. */
export async function baixarDanfse(chaveAcesso, cert) {
  return requisicao('GET', endpoint(`/danfse/${chaveAcesso}`), cert);
}

export { endpoint, config };
