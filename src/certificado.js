// Leitura do certificado digital ICP-Brasil (A1, arquivo .pfx/.p12).
// Extrai a chave privada e o certificado em PEM para: (1) assinar o XML da DPS
// e (2) autenticar por mTLS na API. Certificados A3 (token/cartão) NÃO são
// suportados por este projeto — a API do Emissor Nacional exige o certificado
// para assinar/autenticar e o A3 não expõe a chave privada em arquivo.

import { readFileSync } from 'node:fs';
import forge from 'node-forge';

/**
 * Carrega um certificado A1 (.pfx/.p12) e devolve chave e certificado em PEM.
 * @param {string} caminhoPfx  caminho do arquivo .pfx/.p12
 * @param {string} senha       senha do certificado
 * @returns {{ chavePrivadaPem: string, certificadoPem: string, cadeiaPem: string,
 *            pfxDer: Buffer, senha: string, titular: string, validade: Date }}
 */
export function carregarCertificado(caminhoPfx, senha) {
  const pfxDer = readFileSync(caminhoPfx);
  const p12Asn1 = forge.asn1.fromDer(forge.util.createBuffer(pfxDer.toString('binary')));
  const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, false, senha);

  // Chave privada
  let chavePrivadaPem = null;
  for (const tipo of [forge.pki.oids.pkcs8ShroudedKeyBag, forge.pki.oids.keyBag]) {
    const bags = p12.getBags({ bagType: tipo })[tipo] || [];
    const bag = bags.find((b) => b.key);
    if (bag) {
      chavePrivadaPem = forge.pki.privateKeyToPem(bag.key);
      break;
    }
  }
  if (!chavePrivadaPem) {
    throw new Error('Não foi possível extrair a chave privada. Senha incorreta ou certificado inválido?');
  }

  // Certificados (o primeiro é o do titular; os demais formam a cadeia)
  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [];
  const certs = certBags.map((b) => b.cert).filter(Boolean);
  if (certs.length === 0) {
    throw new Error('Nenhum certificado encontrado no arquivo .pfx.');
  }

  // Titular = certificado que casa com a chave privada (heurística: o primeiro válido)
  const certTitular = certs[0];
  const certificadoPem = forge.pki.certificateToPem(certTitular);
  const cadeiaPem = certs.map((c) => forge.pki.certificateToPem(c)).join('\n');

  const titular =
    certTitular.subject.getField('CN')?.value || '(titular desconhecido)';
  const validade = certTitular.validity.notAfter;

  if (validade < new Date()) {
    throw new Error(`Certificado VENCIDO em ${validade.toISOString()}. Renove antes de emitir.`);
  }

  return { chavePrivadaPem, certificadoPem, cadeiaPem, pfxDer, senha, titular, validade };
}
